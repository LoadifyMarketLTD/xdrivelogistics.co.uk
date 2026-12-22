'use client';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import StatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './hercules/original/components/ui/table';
import { cn } from './hercules/original/lib/utils';
import FinancePage from './hercules/original/routes/_app/finance';
import './hercules/original/hercules-source-scoped.css';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { AGING_BUCKET_LABELS, type AgingBucket } from '../../../lib/finance/accounts';
import { useAuth } from '../AuthContext';
import { useIntegrationStatus } from './useIntegrationStatus';

type Role = 'carrier' | 'broker' | 'customer';
type View = 'dashboard' | 'all' | 'receivable' | 'payable' | 'ready' | 'awaiting' | 'overdue' | 'paid' | 'customers' | 'counterparties' | 'aging' | 'archive' | 'statements';
type Invoice = {
  id: string;
  invoiceNumber: string;
  jobId: string | null;
  counterpartyName: string;
  direction: 'receivable' | 'payable';
  lifecycle: 'draft' | 'awaiting_payment' | 'overdue' | 'paid' | 'archive';
  invoiceStatus: string;
  paymentStatus: string;
  currency: string;
  net: number;
  vat: number;
  gross: number;
  paidAmount: number;
  outstandingAmount: number;
  vatRate: number;
  invoiceDate: string | null;
  dueDate: string | null;
  agingBucket: AgingBucket;
};
type ReadyJob = { id: string; pickupLocation: string | null; deliveryLocation: string | null; clientName: string | null; updatedAt: string | null };
type Counterparty = {
  id: string;
  name: string;
  customerId: string;
  receivable: number;
  payable: number;
  overdue: number;
  invoices: number;
  totalInvoicedCount: number;
  totalInvoicedNet: number;
  totalInvoicedGross: number;
  paymentsReceivedCount: number;
  paymentsReceivedNet: number;
  paymentsReceivedGross: number;
};
type Payload = {
  invoices: Invoice[];
  readyToInvoice: ReadyJob[];
  counterparties: Counterparty[];
  summary: { receivableOutstanding: number; payableOutstanding: number; overdueCount: number; overdueValue: number; paidValue: number; readyToInvoiceCount: number; receivableAging: Record<AgingBucket, number>; payableAging: Record<AgingBucket, number> };
  generatedAt?: string;
  note?: string;
  error?: string;
};

const money = (value: number, currency = 'GBP') => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number(value || 0));
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('en-GB') : 'Not set';
const csvCell = (value: unknown) => {const raw=String(value??'');const safe=typeof value==='string'&&/^\s*[=+@-]/.test(raw)?"'"+raw:raw;return '"'+safe.replace(/"/g,'""')+'"';};

function downloadCsv(filename: string, columns: unknown[], body: unknown[][]) {
  const csv = [columns, ...body].map((row) => row.map(csvCell).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

function downloadRows(rows: Invoice[]) {
  downloadCsv(
    'xdrive-finance-control.csv',
    ['Direction', 'Invoice', 'Job', 'Counterparty', 'Net', 'VAT', 'Gross', 'Paid', 'Outstanding', 'Currency', 'Due', 'Aging', 'Lifecycle'],
    rows.map((invoice) => [invoice.direction, invoice.invoiceNumber, invoice.jobId ?? '', invoice.counterpartyName, invoice.net, invoice.vat, invoice.gross, invoice.paidAmount, invoice.outstandingAmount, invoice.currency, invoice.dueDate ?? '', AGING_BUCKET_LABELS[invoice.agingBucket], invoice.lifecycle]),
  );
}

function downloadCustomers(rows: Counterparty[]) {
  downloadCsv(
    'xdrive-accounts-receivable-customers.csv',
    ['Customer ID', 'Customer', 'Total invoiced Number', 'Total invoiced Net', 'Total invoiced Gross', 'Payment received Number', 'Payment received Net', 'Payment received Gross'],
    rows.map((customer) => [
      customer.customerId,
      customer.name,
      customer.totalInvoicedCount,
      customer.totalInvoicedNet,
      customer.totalInvoicedGross,
      customer.paymentsReceivedCount,
      customer.paymentsReceivedNet,
      customer.paymentsReceivedGross,
    ]),
  );
}

const detailHref = (role: Role, invoice: Invoice) => {
  if (role === 'customer') return `/customer/invoices/${invoice.id}`;
  if (role === 'broker') return invoice.direction === 'receivable'
    ? `/broker/customer-invoices/${invoice.id}`
    : `/broker/carrier-costs/${invoice.id}`;
  return invoice.direction === 'payable'
    ? `/admin/finance/carrier-invoices/${invoice.id}`
    : `/admin/invoices/${invoice.id}`;
};

export function WorkspaceFinanceControl({ role }: { role: Role }) {
  const router = useRouter();
  const { user } = useAuth();
  const { configured } = useIntegrationStatus(user?.companyId);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setPayload(null);
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) { setError('Your session has expired. Please sign in again.'); setLoading(false); return; }
    try {
      const response = await fetch('/api/workspace/finance/control', { headers: { Authorization: `Bearer ${token}` } });
      const body = await response.json().catch(() => null) as Payload | null;
      if (!response.ok || !body) throw new Error(body?.error ?? 'Finance control could not be loaded.');
      setPayload(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Finance control could not be loaded.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const invoices = useMemo(() => payload?.invoices ?? [], [payload?.invoices]);
  const visibleInvoices = useMemo(() => {
    const scoped = invoices;
    if (view === 'dashboard' || view === 'all' || view === 'customers' || view === 'counterparties' || view === 'ready' || view === 'aging' || view === 'statements') return scoped;
    if (view === 'receivable') return invoices.filter((invoice) => invoice.direction === 'receivable');
    if (view === 'payable') return invoices.filter((invoice) => invoice.direction === 'payable');
    if (view === 'awaiting') return scoped.filter((invoice) => invoice.lifecycle === 'awaiting_payment' || invoice.lifecycle === 'overdue');
    return scoped.filter((invoice) => invoice.lifecycle === view);
  }, [invoices, view]);
  const summary = payload?.summary;
  const available = !loading && !error && !!payload && !!payload.generatedAt;
  const customers = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    return (payload?.counterparties ?? [])
      .filter((counterparty) => counterparty.totalInvoicedCount > 0)
      .filter((counterparty) => !query
        || counterparty.name.toLowerCase().includes(query)
        || counterparty.customerId.toLowerCase().includes(query));
  }, [customerQuery, payload?.counterparties]);
  const showReceivables = role !== 'customer';
  const tabs: Array<[View, string]> = role === 'carrier'
    ? [
      ['dashboard', 'Dashboard'], ['all', 'All'], ['receivable', 'Accounts Receivable'],
      ['payable', 'Accounts Payable'], ['ready', 'Ready to Invoice'], ['awaiting', 'Awaiting Payment'],
      ['overdue', 'Overdue'], ['paid', 'Paid'], ['customers', 'Customers'], ['aging', 'Aging'],
      ['archive', 'Archive'], ['statements', 'Statements'],
    ]
    : [
      ['dashboard', 'Dashboard'], ['all', 'All'],
      ...(role === 'customer' ? [] : [['receivable', 'Accounts Receivable'] as [View, string]]),
      ['payable', 'Accounts Payable'],
      ...(role === 'customer' ? [] : [['ready', 'Ready to Invoice'] as [View, string]]),
      ['awaiting', 'Awaiting Payment'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['aging', 'Aging'],
      ['counterparties', 'Counterparties'], ['archive', 'Archive'], ['statements', 'Statements'],
    ];

  const viewSwitcher = (
    <nav className="flex flex-wrap gap-1" aria-label="Finance navigation">
      {tabs.map(([id, label]) => (
        <button
          type="button"
          key={id}
          aria-pressed={view === id}
          onClick={() => setView(id)}
          className={cn('inline-flex h-8 shrink-0 cursor-pointer items-center rounded-md px-3 text-xs font-medium transition-colors', view === id ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
        >
          {label}
        </button>
      ))}
    </nav>
  );
  const failure = error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null;
  const stripeState = configured ? (configured.stripe ? 'ready' as const : 'not_configured' as const) : 'unknown' as const;

  if (view === 'dashboard') return (
    <div className="hercules-original-surface" data-testid={'workspace-finance-control-' + role}>
      <FinancePage
        invoices={invoices}
        role={role}
        available={available}
        loading={loading}
        readyCount={summary?.readyToInvoiceCount ?? null}
        rails={[
          { name: 'Stripe Checkout (card)', note: 'Paid from an approved invoice, buyer to carrier. The carrier needs a connected Stripe account.', state: stripeState },
          { name: 'Xero / Sage export', note: 'CSV, Excel and PDF export is available. Direct sync is not offered.', state: 'not_configured' },
        ]}
        onOpen={(invoice) => router.push(detailHref(role, invoice))}
        onReady={role === 'customer' ? undefined : () => setView('ready')}
        onStatements={() => setView('statements')}
        views={viewSwitcher}
        notice={failure}
      />
    </div>
  );

  return (
    <div className="hercules-original-surface" data-testid={'workspace-finance-control-' + role}>
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Finance and Invoicing"
        description="Your company's recorded XDrive invoices, balances and settlement."
        actions={<><Button variant="secondary" onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="secondary" onClick={() => downloadRows(visibleInvoices)} disabled={!available || !visibleInvoices.length}>Export CSV</Button></>}
        toolbar={viewSwitcher}
      />
      {failure}
      {!available && <p role="status" className="p-6 text-center text-sm text-muted-foreground">{loading ? 'Loading finance records…' : 'Finance records are unavailable. No balances are assumed.'}</p>}
      {available && <>
      {view === 'ready' && (
        <Panel title="Ready to Invoice" description={`${payload?.readyToInvoice?.length ?? 0} completed jobs`}>
          {(payload?.readyToInvoice ?? []).length === 0 ? <div className="p-6 text-center text-sm text-muted-foreground"><strong>{loading ? 'Loading invoice readiness' : 'No completed jobs waiting for an invoice'}</strong></div> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Route</TableHead><TableHead>Updated</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>{(payload?.readyToInvoice ?? []).map((job) => <TableRow key={job.id}><TableCell>{'XDL-' + job.id.slice(0,8).toUpperCase()}</TableCell><TableCell>{job.clientName ?? 'Customer'}</TableCell><TableCell>{job.pickupLocation ?? 'Collection'} → {job.deliveryLocation ?? 'Delivery'}</TableCell><TableCell>{date(job.updatedAt)}</TableCell><TableCell><Button variant="secondary" onClick={() => router.push(role === 'broker' ? '/broker/jobs' : '/admin/jobs/' + job.id)}>Open job</Button></TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {view === 'customers' && role === 'carrier' && (
        <Panel title="Customers" description="Invoiced and received totals" actions={<Button variant="secondary" onClick={() => downloadCustomers(customers)} disabled={!customers.length}>Export CSV</Button>}>
          <div className="border-b px-4 py-3"><Input type="search" aria-label="Search customers" className="h-8 max-w-sm" value={customerQuery} onChange={(event) => setCustomerQuery(event.target.value)} placeholder="Customer name or ID" /></div>
          {customers.length === 0 ? <div className="p-6 text-center text-sm text-muted-foreground"><strong>{loading ? 'Loading customers' : 'No customer invoice activity'}</strong></div> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Customer ID</TableHead><TableHead>Customer</TableHead><TableHead>Invoices</TableHead><TableHead>Net</TableHead><TableHead>Gross</TableHead><TableHead>Payments</TableHead><TableHead>Paid gross</TableHead></TableRow></TableHeader><TableBody>{customers.map((customer) => <TableRow key={customer.id}><TableCell>{customer.customerId || ''}</TableCell><TableCell><strong>{customer.name}</strong></TableCell><TableCell>{customer.totalInvoicedCount}</TableCell><TableCell>{money(customer.totalInvoicedNet)}</TableCell><TableCell>{money(customer.totalInvoicedGross)}</TableCell><TableCell>{customer.paymentsReceivedCount}</TableCell><TableCell>{money(customer.paymentsReceivedGross)}</TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {(view === 'aging' || view === 'statements') && (
        <Panel
          title={view === 'statements' ? 'Finance statement' : 'Aging analysis'}
          description="Open invoices by days past due"
          actions={view === 'statements' && role === 'carrier' ? <Button size="sm" variant="secondary" onClick={() => router.push('/admin/finance/statements')}>Open income statement</Button> : undefined}
        >
          <Table>
            <TableHeader><TableRow><TableHead>Days past due</TableHead>{showReceivables ? <TableHead>Receivable</TableHead> : null}<TableHead>Payable</TableHead></TableRow></TableHeader>
            <TableBody>
              {(Object.keys(AGING_BUCKET_LABELS) as AgingBucket[]).map((bucket) => (
                <TableRow key={bucket}>
                  <TableCell className="font-medium">{AGING_BUCKET_LABELS[bucket]}</TableCell>
                  {showReceivables ? <TableCell>{money(summary?.receivableAging?.[bucket] ?? 0)}</TableCell> : null}
                  <TableCell>{money(summary?.payableAging?.[bucket] ?? 0)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}

      {view === 'counterparties' && (
        <Panel title="Counterparties" description="Balances by company">
          {(payload?.counterparties ?? []).length === 0 ? <div className="p-6 text-center text-sm text-muted-foreground"><strong>{loading ? 'Loading counterparties' : 'No counterparty finance activity'}</strong></div> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Counterparty</TableHead><TableHead>Invoices</TableHead><TableHead>Receivable</TableHead><TableHead>Payable</TableHead><TableHead>Overdue</TableHead></TableRow></TableHeader><TableBody>{(payload?.counterparties ?? []).map((counterparty) => <TableRow key={counterparty.id}><TableCell><strong>{counterparty.name}</strong></TableCell><TableCell>{counterparty.invoices}</TableCell><TableCell>{money(counterparty.receivable)}</TableCell><TableCell>{money(counterparty.payable)}</TableCell><TableCell>{money(counterparty.overdue)}</TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {!['dashboard','ready','customers','aging','statements','counterparties'].includes(view) && (
        <Panel title={view === 'receivable' ? 'Accounts Receivable' : view === 'payable' ? 'Accounts Payable' : 'Invoice register'} description={`${visibleInvoices.length} records`}>
          {visibleInvoices.length === 0 ? <div className="p-6 text-center text-sm text-muted-foreground"><strong>{loading ? 'Loading finance control' : 'No finance records in this view'}</strong></div> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Direction</TableHead><TableHead>Invoice</TableHead><TableHead>Counterparty</TableHead><TableHead>Net</TableHead><TableHead>VAT</TableHead><TableHead>Gross</TableHead><TableHead>Paid</TableHead><TableHead>Outstanding</TableHead><TableHead>Due</TableHead><TableHead>Aging</TableHead><TableHead>State</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>{visibleInvoices.map((invoice) => <TableRow key={invoice.id}><TableCell><StatusBadge tone={invoice.direction === 'receivable' ? 'info' : 'warning'}>{invoice.direction === 'receivable' ? 'AR' : 'AP'}</StatusBadge></TableCell><TableCell><strong>{invoice.invoiceNumber}</strong></TableCell><TableCell>{invoice.counterpartyName}</TableCell><TableCell>{money(invoice.net, invoice.currency)}</TableCell><TableCell>{money(invoice.vat, invoice.currency)}</TableCell><TableCell>{money(invoice.gross, invoice.currency)}</TableCell><TableCell>{money(invoice.paidAmount, invoice.currency)}</TableCell><TableCell>{money(invoice.outstandingAmount, invoice.currency)}</TableCell><TableCell>{date(invoice.dueDate)}</TableCell><TableCell>{AGING_BUCKET_LABELS[invoice.agingBucket]}</TableCell><TableCell><StatusBadge tone={invoice.lifecycle === 'paid' ? 'success' : invoice.lifecycle === 'overdue' ? 'danger' : invoice.lifecycle === 'archive' ? 'neutral' : 'warning'}>{invoice.lifecycle.replace(/_/g,' ')}</StatusBadge></TableCell><TableCell><Button variant="secondary" onClick={() => router.push(detailHref(role, invoice))}>Open</Button></TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      </>}
      {payload?.note ? <div className="text-xs text-muted-foreground">{payload.note}</div> : null}
    </PageContainer>
    </div>
  );
}

'use client';
import PageContainer from './hercules/page-container';
import PageHeader from './hercules/page-header';
import { Button } from './hercules/original-button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './hercules/original-table';
import Panel from './hercules/panel';
import HerculesFinanceLedger from './hercules/finance-ledger';


import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { AGING_BUCKET_LABELS, type AgingBucket } from '../../../lib/finance/accounts';
import { AlertBanner } from './WorkspaceUI';
import StatusBadge from './hercules/status-badge';
import styles from './InvoiceProFinance.module.css';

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

  return (
    <PageContainer className="hercules-role-dashboard">
    <div data-testid={'workspace-finance-control-' + role} className={styles.surface}>
      <PageHeader eyebrow="Business" title="Finance and Invoicing" description="Canonical XDrive invoice records, outstanding balances, settlement and ageing. Figures refer to loaded ledger records." actions={<div className={styles.heroActions}><Button variant="secondary" onClick={() => setView('statements')}>Statements</Button><Button variant="secondary" onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="secondary" onClick={() => downloadRows(visibleInvoices)} disabled={!available||!visibleInvoices.length}>Export CSV</Button>{role !== 'customer' && <Button variant="commercial" onClick={() => setView('ready')}>+ Create invoice</Button>}</div>} toolbar={<nav className={styles.nav} aria-label="Finance navigation">{tabs.map(([id,label])=><button type="button" key={id} className={styles.navButton} data-active={view===id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</nav>}/>
      {error ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
      {view === 'dashboard' && <HerculesFinanceLedger invoices={invoices} role={role} available={available} loading={loading} readyCount={summary?.readyToInvoiceCount??null} onOpen={invoice=>router.push(detailHref(role,invoice))} onReady={()=>setView('ready')} onStatements={()=>setView('statements')} onCustomers={()=>setView(role==='carrier'?'customers':'counterparties')} onExport={downloadRows}/>}
      {view !== 'dashboard' && !available && <p role="status" className="hercules-role-empty">{loading?'Loading finance control...':'Finance records are unavailable; no balances inferred.'}</p>}
      {available && <>
      {view === 'ready' && (
        <Panel>
          <div className={styles.registerHead}><div><div className={styles.panelKicker}>Invoice readiness</div><div className={styles.registerTitle}>Ready to Invoice</div></div><span className={styles.registerMeta}>{payload?.readyToInvoice?.length ?? 0} jobs</span></div>
          {(payload?.readyToInvoice ?? []).length === 0 ? <div className={styles.empty}><strong>{loading ? 'Loading invoice readiness' : 'No completed jobs waiting for an invoice'}</strong></div> : (
            <div className={styles.tableWrap}><Table><TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Route</TableHead><TableHead>Updated</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>{(payload?.readyToInvoice ?? []).map((job) => <TableRow key={job.id}><TableCell>{'XDL-' + job.id.slice(0,8).toUpperCase()}</TableCell><TableCell>{job.clientName ?? 'Customer'}</TableCell><TableCell>{job.pickupLocation ?? 'Collection'}  {job.deliveryLocation ?? 'Delivery'}</TableCell><TableCell>{date(job.updatedAt)}</TableCell><TableCell><Button variant="secondary" onClick={() => router.push(role === 'broker' ? '/broker/jobs' : '/admin/jobs/' + job.id)}>Open job</Button></TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {view === 'customers' && role === 'carrier' && (
        <Panel>
          <div className={styles.registerHead}><div><div className={styles.panelKicker}>Account performance</div><div className={styles.registerTitle}>Customers</div></div><Button variant="secondary" onClick={() => downloadCustomers(customers)} disabled={!customers.length}>Export CSV</Button></div>
          <div style={{padding:14,borderBottom:'1px solid #e4eaf1'}}><input value={customerQuery} onChange={(event) => setCustomerQuery(event.target.value)} placeholder="Customer name or ID" style={{minHeight:38,width:'min(360px,100%)',border:'1px solid #cbd5e1',borderRadius:8,padding:'0 12px'}} /></div>
          {customers.length === 0 ? <div className={styles.empty}><strong>{loading ? 'Loading customers' : 'No customer invoice activity'}</strong></div> : (
            <div className={styles.tableWrap}><Table><TableHeader><TableRow><TableHead>Customer ID</TableHead><TableHead>Customer</TableHead><TableHead>Invoices</TableHead><TableHead>Net</TableHead><TableHead>Gross</TableHead><TableHead>Payments</TableHead><TableHead>Paid gross</TableHead></TableRow></TableHeader><TableBody>{customers.map((customer) => <TableRow key={customer.id}><TableCell>{customer.customerId || ''}</TableCell><TableCell><strong>{customer.name}</strong></TableCell><TableCell>{customer.totalInvoicedCount}</TableCell><TableCell>{money(customer.totalInvoicedNet)}</TableCell><TableCell>{money(customer.totalInvoicedGross)}</TableCell><TableCell>{customer.paymentsReceivedCount}</TableCell><TableCell>{money(customer.paymentsReceivedGross)}</TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {(view === 'aging' || view === 'statements') && (
        <Panel>
          <div className={styles.panelHeader}><div><div className={styles.panelKicker}>{view === 'statements' ? 'Statements' : 'Aging'}</div><h2 className={styles.panelTitle}>{view === 'statements' ? 'Finance statement' : 'Aging analysis'}</h2></div>{view==='statements'&&role==='carrier'&&<Button type="button" variant="secondary" onClick={()=>router.push('/admin/finance/statements')}>Open income statement</Button>}</div>
          <div className={styles.flow}>
            {(Object.keys(AGING_BUCKET_LABELS) as AgingBucket[]).map((bucket) => (
              <div className={styles.flowRow} key={bucket}>
                <span className={styles.dot} />
                <div>
                  <div className={styles.flowLabel}>{AGING_BUCKET_LABELS[bucket]}</div>
                  {showReceivables && (
                    <div className={styles.flowSub}>Receivable: {money(summary?.receivableAging?.[bucket] ?? 0)}</div>
                  )}
                  <div className={styles.flowSub}>Payable: {money(summary?.payableAging?.[bucket] ?? 0)}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {view === 'counterparties' && (
        <Panel>
          <div className={styles.registerHead}><div><div className={styles.panelKicker}>Accounts</div><div className={styles.registerTitle}>Counterparties</div></div></div>
          {(payload?.counterparties ?? []).length === 0 ? <div className={styles.empty}><strong>{loading ? 'Loading counterparties' : 'No counterparty finance activity'}</strong></div> : (
            <div className={styles.tableWrap}><Table><TableHeader><TableRow><TableHead>Counterparty</TableHead><TableHead>Invoices</TableHead><TableHead>Receivable</TableHead><TableHead>Payable</TableHead><TableHead>Overdue</TableHead></TableRow></TableHeader><TableBody>{(payload?.counterparties ?? []).map((counterparty) => <TableRow key={counterparty.id}><TableCell><strong>{counterparty.name}</strong></TableCell><TableCell>{counterparty.invoices}</TableCell><TableCell>{money(counterparty.receivable)}</TableCell><TableCell>{money(counterparty.payable)}</TableCell><TableCell>{money(counterparty.overdue)}</TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      {!['dashboard','ready','customers','aging','statements','counterparties'].includes(view) && (
        <Panel>
          <div className={styles.registerHead}><div><div className={styles.panelKicker}>Invoice operations</div><div className={styles.registerTitle}>{view === 'receivable' ? 'Accounts Receivable' : view === 'payable' ? 'Accounts Payable' : 'Invoice register'}</div></div><span className={styles.registerMeta}>{visibleInvoices.length} records</span></div>
          {visibleInvoices.length === 0 ? <div className={styles.empty}><strong>{loading ? 'Loading finance control' : 'No finance records in this view'}</strong></div> : (
            <div className={styles.tableWrap}><Table><TableHeader><TableRow><TableHead>Direction</TableHead><TableHead>Invoice</TableHead><TableHead>Counterparty</TableHead><TableHead>Net</TableHead><TableHead>VAT</TableHead><TableHead>Gross</TableHead><TableHead>Paid</TableHead><TableHead>Outstanding</TableHead><TableHead>Due</TableHead><TableHead>Aging</TableHead><TableHead>State</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>{visibleInvoices.map((invoice) => <TableRow key={invoice.id}><TableCell><StatusBadge tone={invoice.direction === 'receivable' ? 'info' : 'warning'}>{invoice.direction === 'receivable' ? 'AR' : 'AP'}</StatusBadge></TableCell><TableCell><strong>{invoice.invoiceNumber}</strong></TableCell><TableCell>{invoice.counterpartyName}</TableCell><TableCell>{money(invoice.net, invoice.currency)}</TableCell><TableCell>{money(invoice.vat, invoice.currency)}</TableCell><TableCell>{money(invoice.gross, invoice.currency)}</TableCell><TableCell>{money(invoice.paidAmount, invoice.currency)}</TableCell><TableCell>{money(invoice.outstandingAmount, invoice.currency)}</TableCell><TableCell>{date(invoice.dueDate)}</TableCell><TableCell>{AGING_BUCKET_LABELS[invoice.agingBucket]}</TableCell><TableCell><StatusBadge tone={invoice.lifecycle === 'paid' ? 'success' : invoice.lifecycle === 'overdue' ? 'danger' : invoice.lifecycle === 'archive' ? 'neutral' : 'warning'}>{invoice.lifecycle.replace(/_/g,' ')}</StatusBadge></TableCell><TableCell><Button variant="secondary" onClick={() => router.push(detailHref(role, invoice))}>Open</Button></TableCell></TableRow>)}</TableBody></Table></div>
          )}
        </Panel>
      )}

      </>}
      {payload?.note ? <div className={styles.registerMeta}>{payload.note}</div> : null}
    </div>
    </PageContainer>
  );
}

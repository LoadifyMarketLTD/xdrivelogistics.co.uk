'use client';


import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import {
  toCanonicalInvoiceStatusWithDueDate,
  toCanonicalPaymentStatus,
  type CanonicalInvoiceStatus,
  type CanonicalPaymentStatus,
} from '../../../lib/invoiceStatus';
import OwnerPaymentReports from '../_components/OwnerPaymentReports';
import { AlertTriangle, Banknote, FileClock, Landmark, Receipt } from 'lucide-react';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import DataTable, {type Column} from '../../components/workspace/hercules/original/components/data-table';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import type { Tone } from '../../components/workspace/hercules/original/lib/status';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

type InvoiceStatus = CanonicalInvoiceStatus;
type PaymentStatus = CanonicalPaymentStatus;

type InvoiceRow = {
  id: string;
  invoice_number: string;
  job_ref: string;
  job_id: string | null;
  invoice_date: string;
  due_date: string;
  status: InvoiceStatus;
  payment_status: PaymentStatus;
  client_name: string;
  amount: number;
  net_amount: number;
  vat_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  currency: string;
};

type EligibleJob = {
  id: string;
  pickup_location: string | null;
  delivery_location: string | null;
  pickup_datetime: string | null;
  delivery_datetime: string | null;
  client_name: string | null;
  customer_reference: string | null;
  status: string;
  commercial_mode: 'marketplace' | 'direct';
  agreed_amount: number | null;
  direct_invoice_amount: number | null;
  currency: string;
  invoice: {
    id: string;
    invoice_number: string | null;
    status: string;
    amount: number | null;
    client_name: string | null;
    delivery_state: string | null;
  } | null;
};

type FinanceSummary = {
  total: number;
  draft: number;
  sent: number;
  overdue: number;
  paid: number;
  disputed: number;
  cancelled: number;
};

type ValueSummary = { net: number; vat: number; gross: number; paid: number; outstanding: number; issuedNet: number; issuedVat: number; issuedGross: number; issuedOutstanding: number };
type FinanceSection = 'dashboard' | 'register' | 'ready' | 'customers' | 'statements' | 'payments';
type FinanceRegisterFilter = InvoiceStatus | 'All' | 'AwaitingPayment';

const STATUS_TABS: Array<{ id: InvoiceStatus | 'All'; label: string }> = [
  { id: 'All', label: 'All' },
  { id: 'Draft', label: 'Draft' },
  { id: 'Sent', label: 'Sent' },
  { id: 'Overdue', label: 'Overdue' },
  { id: 'Paid', label: 'Paid' },
  { id: 'Disputed', label: 'Disputed' },
  { id: 'Cancelled', label: 'Cancelled' },
];

const money = (amount: number, currency = 'GBP') =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number(amount ?? 0));

const date = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'Not set';

const getToken = async () => readRouteAuthAccessToken();

function statusTone(status: InvoiceStatus): Tone {
  if (status === 'Paid') return 'success';
  if (status === 'Sent') return 'primary';
  if (status === 'Overdue') return 'danger';
  if (status === 'Disputed') return 'accent';
  if (status === 'Cancelled') return 'neutral';
  return 'warning';
}

function paymentTone(status: PaymentStatus): Tone {
  if (status === 'paid') return 'success';
  if (status === 'partially_paid') return 'primary';
  if (status === 'overdue') return 'danger';
  if (status === 'disputed') return 'accent';
  if (status === 'refunded') return 'neutral';
  return 'warning';
}

export default function DriverFinancePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const isOwnerDriver = resolveWorkspaceRole(user) === 'owner_driver';
  const financeView = searchParams.get('view') === 'payables' ? 'payables' : 'receivables';
  const canGenerateInvoices = (user?.membershipRole === 'owner' || user?.membershipRole === 'admin') && financeView === 'receivables';
  const [activeTab, setActiveTab] = useState<FinanceRegisterFilter>('All');
  const [search, setSearch] = useState('');
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [values, setValues] = useState<ValueSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [section, setSection] = useState<FinanceSection>('dashboard');
  const [eligibleJobs, setEligibleJobs] = useState<EligibleJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [generatingJobId, setGeneratingJobId] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState('');

  const loadInvoices = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const token = await getToken();
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      setLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams();
      params.set('view', financeView);
      if (activeTab === 'AwaitingPayment') params.set('payment_scope', 'awaiting');
      else if (activeTab !== 'All') params.set('invoice_status', activeTab);
      const response = await fetch(`/api/driver/finance/invoices?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await response.json().catch(() => null)) as {
        rows?: InvoiceRow[];
        invoiceSummary?: FinanceSummary;
        valueSummary?: ValueSummary;
        error?: string;
      } | null;
      if (!response.ok) throw new Error(payload?.error ?? 'Failed to load invoices.');

      setInvoices((payload?.rows ?? []).map((row) => ({
        ...row,
        status: toCanonicalInvoiceStatusWithDueDate(row.status, row.due_date),
        payment_status: toCanonicalPaymentStatus(row.payment_status),
      })));
      setSummary(payload?.invoiceSummary ?? null);
      setValues(payload?.valueSummary ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, financeView]);

  useEffect(() => { void loadInvoices(); }, [loadInvoices]);

  const loadEligibleJobs = useCallback(async () => {
    if (!canGenerateInvoices) return;
    setJobsLoading(true);
    setGenerateError('');
    const token = await getToken();
    if (!token) {
      setGenerateError('Your session has expired. Please sign in again.');
      setJobsLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/driver/finance/jobs/eligible', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await response.json().catch(() => null)) as { rows?: EligibleJob[]; error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? 'Failed to load completed jobs.');
      setEligibleJobs(payload?.rows ?? []);
    } catch (reason) {
      setGenerateError(reason instanceof Error ? reason.message : 'Failed to load completed jobs.');
    } finally {
      setJobsLoading(false);
    }
  }, [canGenerateInvoices]);

  useEffect(() => {
    if (canGenerateInvoices) void loadEligibleJobs();
  }, [canGenerateInvoices, loadEligibleJobs]);

  const uninvoicedJobs = useMemo(() => eligibleJobs.filter((job) => !job.invoice), [eligibleJobs]);

  const generateInvoice = async (jobId: string) => {
    if (!canGenerateInvoices) return;
    setGeneratingJobId(jobId);
    setGenerateError('');
    const token = await getToken();
    if (!token) {
      setGenerateError('Your session has expired. Please sign in again.');
      setGeneratingJobId(null);
      return;
    }

    try {
      const response = await fetch(`/api/driver/finance/jobs/${jobId}/generate-invoice`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const payload = (await response.json().catch(() => null)) as { invoice?: { id: string }; error?: string } | null;
      if (!response.ok || !payload?.invoice?.id) throw new Error(payload?.error ?? 'Invoice could not be generated.');
      // Draft creation must be distinct from the explicit review and Send action.
      router.push(`/driver/finance/invoices/${payload.invoice.id}/edit`);
    } catch (reason) {
      setGenerateError(reason instanceof Error ? reason.message : 'Invoice could not be generated.');
    } finally {
      setGeneratingJobId(null);
    }
  };

  const counts = useMemo(() => ({
    All: summary?.total ?? 0,
    Draft: summary?.draft ?? 0,
    Sent: summary?.sent ?? 0,
    Overdue: summary?.overdue ?? 0,
    Paid: summary?.paid ?? 0,
    Disputed: summary?.disputed ?? 0,
    Cancelled: summary?.cancelled ?? 0,
  }), [summary]);

  const selectSection = (next: FinanceSection, tab: FinanceRegisterFilter = 'All') => {
    setSection(next);
    setActiveTab(tab);
    if (next === 'ready' && canGenerateInvoices) void loadEligibleJobs();
  };

  const customers = useMemo(() => {
    const map = new Map<string, { name: string; invoices: number; billed: number; outstanding: number }>();
    for (const invoice of invoices) {
      const key = invoice.client_name || 'Unknown customer';
      const current = map.get(key) ?? { name: key, invoices: 0, billed: 0, outstanding: 0 };
      current.invoices += 1;
      if (invoice.status !== 'Draft' && invoice.status !== 'Cancelled') {
        current.billed += Number(invoice.amount || 0);
        current.outstanding += Number(invoice.outstanding_amount || 0);
      }
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name));
  }, [invoices]);

  // Original 4179 Finance page hierarchy and components. Invoice Pro's
  // authorized server ledger, explicit draft generation and detail workflows
  // stay in the functional handlers above, not in a second visual application.
  const available=!loading&&!error&&summary!==null&&values!==null;
  const cash=(value:number|undefined)=>available&&typeof value==='number'&&Number.isFinite(value)?money(value):null;
  const readyValue=canGenerateInvoices&&!jobsLoading&&!generateError?money(uninvoicedJobs.reduce((sum,job)=>sum+Number(job.agreed_amount??job.direct_invoice_amount??0),0)):null;
  const tabs=[{id:'dashboard',label:'Dashboard',active:section==='dashboard',onSelect:()=>selectSection('dashboard')},
    {id:'all',label:'All',active:section==='register'&&activeTab==='All',onSelect:()=>selectSection('register','All')},
    ...(financeView==='receivables'?[{id:'ready',label:'Ready To Invoice',active:section==='ready',onSelect:()=>selectSection('ready')}]:[]),
    {id:'awaiting',label:'Awaiting Payment',active:section==='register'&&activeTab==='AwaitingPayment',onSelect:()=>selectSection('register','AwaitingPayment')},
    {id:'paid',label:'Paid',active:section==='register'&&activeTab==='Paid',onSelect:()=>selectSection('register','Paid')},
    {id:'accounts',label:financeView==='payables'?'Suppliers':'Customers',active:section==='customers',onSelect:()=>selectSection('customers','All')},
    {id:'archive',label:'Archive',active:section==='register'&&activeTab==='Cancelled',onSelect:()=>selectSection('register','Cancelled')},
    {id:'statements',label:'Statements',active:section==='statements',onSelect:()=>selectSection('statements','All')},
    ...(isOwnerDriver?[{id:'payments',label:'Payment Reports',active:section==='payments',onSelect:()=>selectSection('payments','All')}]:[])];
  const openInvoice=(invoice:InvoiceRow)=>router.push(financeView==='payables'?'/driver/finance/payables/'+invoice.id:'/driver/finance/invoices/'+invoice.id);
  const invoiceColumns:Column<InvoiceRow>[]=[
    {key:'number',header:'Invoice',sortValue:i=>i.invoice_number,cell:i=><div className="font-mono text-xs font-medium">{i.invoice_number}<p className="text-muted-foreground">{date(i.invoice_date)}</p></div>},
    {key:'party',header:financeView==='payables'?'Supplier / job':'Customer / job',sortValue:i=>i.client_name,cell:i=><div className="flex flex-col"><span>{i.client_name}</span><span className="text-xs text-muted-foreground">{i.job_id?'Job #'+i.job_id.slice(0,8).toUpperCase():i.job_ref}</span></div>},
    {key:'due',header:'Due',sortValue:i=>i.due_date,cell:i=>date(i.due_date)},
    {key:'gross',header:'Total',align:'right',sortValue:i=>i.amount,cell:i=><div>{money(i.amount,i.currency)}<p className="text-xs text-muted-foreground">Net {money(i.net_amount,i.currency)} VAT {money(i.vat_amount,i.currency)}</p></div>},
    {key:'status',header:'Invoice state',cell:i=><StatusBadge tone={statusTone(i.status)}>{i.status}</StatusBadge>,sortValue:i=>i.status},
    {key:'payment',header:'Payment',cell:i=><StatusBadge tone={paymentTone(i.payment_status)}>{i.payment_status.replace(/_/g,' ')}</StatusBadge>},
    {key:'outstanding',header:'Outstanding',align:'right',sortValue:i=>i.outstanding_amount,cell:i=>money(i.outstanding_amount,i.currency)},
    {key:'action',header:'Action',cell:i=><Button size="sm" variant="secondary" onClick={e=>{e.stopPropagation();openInvoice(i)}}>{financeView==='payables'&&i.outstanding_amount>0?'Review & Pay':'Open'}</Button>}
  ];
  const eligibleColumns:Column<EligibleJob>[]=[
    {key:'ref',header:'Job',cell:j=>'JOB-'+j.id.slice(0,8).toUpperCase()},
    {key:'route',header:'Route',cell:j=>(j.pickup_location??'Collection')+' to '+(j.delivery_location??'Delivery')},
    {key:'customer',header:'Customer',cell:j=>j.client_name??'Not supplied'},
    {key:'amount',header:'Amount',align:'right',cell:j=>{const amount=j.invoice?.amount??j.agreed_amount??j.direct_invoice_amount;return amount==null?'TBC':money(amount,j.currency)}},
    {key:'invoice',header:'Invoice',cell:j=>j.invoice?.invoice_number??'Ready for draft'},
    {key:'action',header:'Action',cell:j=><Button size="sm" variant="commercial" disabled={!canGenerateInvoices||generatingJobId===j.id} onClick={()=>void generateInvoice(j.id)}>{generatingJobId===j.id?'Preparing':j.invoice?'Open invoice':'Create invoice'}</Button>}
  ];
  const customerColumns:Column<(typeof customers)[number]>[]=[
    {key:'name',header:'Account',sortValue:c=>c.name,cell:c=>c.name},
    {key:'invoices',header:'Invoices',sortValue:c=>c.invoices,cell:c=>c.invoices},
    {key:'billed',header:'Billed',align:'right',sortValue:c=>c.billed,cell:c=>money(c.billed)},
    {key:'outstanding',header:'Outstanding',align:'right',sortValue:c=>c.outstanding,cell:c=>money(c.outstanding)}
  ];
  const shown=invoices.filter(i=>[i.invoice_number,i.client_name,i.job_id,i.job_ref,i.status,i.payment_status].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const facts=[['Gross invoiced',cash(values?.issuedGross)],['Net',cash(values?.issuedNet)],['VAT',cash(values?.issuedVat)],['Recorded paid',cash(values?.paid)],['Outstanding',cash(values?.issuedOutstanding)]];
  return (
    <ProtectedRoute allowedRoles={['driver', 'company_admin', 'owner']}>
      <div className="hercules-original-surface" data-testid="hercules-driver-finance" data-owner-finance={isOwnerDriver?"true":undefined}>
        <PageContainer>
          <PageHeader eyebrow="Business" title="Finance and Invoicing"
            description="Recorded XDrive invoices, balances and settlement; open an invoice to review, send or pay through its authorized workflow."
            actions={<><Button variant="secondary" onClick={()=>router.push(financeView==='receivables'?'/driver/finance?view=payables':'/driver/finance')}>{financeView==='receivables'?'Accounts Payable':'Accounts Receivable'}</Button><Button variant="secondary" onClick={()=>selectSection('statements','All')}>Statement</Button>{canGenerateInvoices&&<Button variant="commercial" onClick={()=>selectSection('ready')}>Create invoice</Button>}</>}
            toolbar={<div className="flex flex-wrap gap-2" role="tablist" aria-label="Finance views">{tabs.map(t=><Button key={t.id} size="sm" role="tab" aria-selected={t.active} variant={t.active?'default':'secondary'} onClick={t.onSelect}>{t.label}</Button>)}</div>}
          />
          {error&&<Alert variant="destructive">{error}</Alert>}{generateError&&<Alert variant="destructive">{generateError}</Alert>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={financeView==='receivables'?'Ready to invoice':'Open payables'} value={financeView==='receivables'?readyValue:cash(values?.issuedOutstanding)} icon={Receipt} tone="accent" />
            <KpiCard label="Awaiting payment" value={cash(values?.issuedOutstanding)} icon={FileClock}/>
            <KpiCard label="Payments recorded" value={cash(values?.paid)} icon={Banknote} tone="success" hint="Partial settlements included" />
            <KpiCard label="Currency" value={available?'GBP':null} icon={Landmark} tone="neutral" />
          </div>
          {section==='dashboard'&&<div className="grid gap-4 lg:grid-cols-2">
            <Panel title={financeView==='receivables'?'Receivables flow':'Payables flow'} actions={<Button variant="secondary" size="sm" onClick={()=>selectSection('register','All')}>Open register</Button>} bodyClassName="p-4">
              <dl className="space-y-3">{facts.map(([label,value])=><div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value??'Unavailable'}</dd></div>)}</dl>
            </Panel>
            <Panel title="What needs you" bodyClassName="space-y-3 p-4">
              <p className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4"/>{available?counts.Overdue+counts.Disputed===0?'No finance items need your attention.':counts.Overdue+' overdue · '+counts.Disputed+' disputed':'Finance attention unavailable.'}</p>
              <div className="flex flex-wrap gap-2">{canGenerateInvoices&&<Button variant="commercial" onClick={()=>selectSection('ready')}>Create invoice</Button>}<Button variant="secondary" onClick={()=>selectSection('customers','All')}>{financeView==='payables'?'Suppliers':'Customers'}</Button><Button variant="secondary" onClick={()=>selectSection('statements','All')}>Statements</Button></div>
            </Panel>
          </div>}
          {section==='ready'&&financeView==='receivables'&&<Panel title="POD-complete jobs: create or open invoice" actions={<Button variant="secondary" size="sm" onClick={()=>void loadEligibleJobs()} disabled={jobsLoading}>Refresh</Button>}>
            <DataTable rows={eligibleJobs} columns={eligibleColumns} rowKey={j=>j.id} emptyTitle={jobsLoading?'Loading completed jobs':generateError?'Eligible jobs unavailable':'No eligible invoices'} />
          </Panel>}
          {section==='customers'&&<Panel title={financeView==='payables'?'Suppliers':'Customers'}><DataTable rows={customers} columns={customerColumns} rowKey={c=>c.name} emptyTitle={loading?'Loading accounts':'No account activity yet'}/></Panel>}
          {section==='payments'&&isOwnerDriver&&<OwnerPaymentReports key={financeView} view={financeView}/>}
          {section==='statements'&&<Panel title="Finance statement" bodyClassName="p-4"><dl className="space-y-3">{facts.map(([label,value])=><div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value??'Unavailable'}</dd></div>)}</dl></Panel>}
          {section==='register'&&<Panel title={financeView==='payables'?'Accounts Payable':'Accounts Receivable'} actions={<Button variant="secondary" size="sm" onClick={()=>void loadInvoices()} disabled={loading}>Refresh</Button>}>
            <TableToolbar<FinanceRegisterFilter> search={search} onSearch={setSearch} placeholder="Invoice, customer or job" value={activeTab} onChange={setActiveTab} filters={STATUS_TABS.map(tab=>({value:tab.id,label:tab.label,count:available?counts[tab.id]:undefined}))}/>
            <DataTable rows={shown} columns={invoiceColumns} rowKey={i=>i.id} onRowClick={openInvoice} emptyTitle={loading?'Loading invoices':error?'Invoice register unavailable':'No invoices in this view'}/>
          </Panel>}
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

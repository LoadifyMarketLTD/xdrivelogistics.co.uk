'use client';


import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import {
  isAwaitingPaymentInvoiceStatus,
  toCanonicalInvoiceStatusWithDueDate,
  toCanonicalPaymentStatus,
  type CanonicalInvoiceStatus,
  type CanonicalPaymentStatus,
} from '../../../lib/invoiceStatus';
import OwnerPaymentReports from '../_components/OwnerPaymentReports';
import { FinanceAgeingPanel, FinanceKpiGrid, FinanceRegisterLayout } from '../../components/workspace/hercules/original/routes/_app/finance';
import { invoiceAgingBucket, AGING_BUCKET_LABELS } from '../../../lib/finance/accounts';
import { openInvoiceAgeingRows } from '../../components/workspace/hercules/finance-ledger-model';
import { AlertTriangle, Banknote, FileClock, Landmark, Receipt } from 'lucide-react';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import DataTable, {type Column} from '../../components/workspace/hercules/original/components/data-table';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import ExportMenu from '../../components/workspace/hercules/original/components/export-menu';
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

const STATUS_TABS: Array<{ id: FinanceRegisterFilter; label: string }> = [
  { id: 'All', label: 'All' },
  { id: 'Draft', label: 'Draft' },
  { id: 'Sent', label: 'Sent' },
  { id: 'AwaitingPayment', label: 'Awaiting Payment' },
  { id: 'Overdue', label: 'Overdue' },
  { id: 'Paid', label: 'Paid' },
  { id: 'Disputed', label: 'Disputed' },
  { id: 'Cancelled', label: 'Archive / Cancelled' },
];

const money=(amount:number|null|undefined,currency:string|null|undefined):string=>{
  if(typeof amount!=='number'||!Number.isFinite(amount)||typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency))return 'Unavailable';
  try{return new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(amount)}catch{return 'Unavailable'}
};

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
  const [eligibleAvailable,setEligibleAvailable]=useState(false);
  const [generatingJobId, setGeneratingJobId] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState('');
  const invoiceRequestVersion=useRef(0);

  const loadInvoices = useCallback(async () => {
    const version=++invoiceRequestVersion.current;
    setInvoices([]);setSummary(null);setValues(null);
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const token = await getToken();
    if(version!==invoiceRequestVersion.current)return;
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
      if(version!==invoiceRequestVersion.current)return;
      setInvoices((payload?.rows ?? []).map((row) => ({
        ...row,
        status: toCanonicalInvoiceStatusWithDueDate(row.status, row.due_date),
        payment_status: toCanonicalPaymentStatus(row.payment_status),
      })));
      setSummary(payload?.invoiceSummary ?? null);
      setValues(payload?.valueSummary ?? null);
    } catch (reason) {
      if(version===invoiceRequestVersion.current)setError(reason instanceof Error ? reason.message : 'Failed to load invoices.');
    } finally {
      if(version===invoiceRequestVersion.current)setLoading(false);
    }
  }, [activeTab, financeView]);

  useEffect(() => { void loadInvoices(); return ()=>{invoiceRequestVersion.current++;}; }, [loadInvoices]);

  const loadEligibleJobs = useCallback(async () => {
    if (!canGenerateInvoices) return;
    setJobsLoading(true);
    setEligibleAvailable(false);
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
      setEligibleAvailable(true);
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
    const map = new Map<string, { name: string; currency:string; invoices: number; billed: number; outstanding: number; amountsValid:boolean }>();
    for (const invoice of invoices) {
      const name=invoice.client_name||'Unknown customer';
      const key=name+'|'+invoice.currency;
      const current=map.get(key)??{name,currency:invoice.currency,invoices:0,billed:0,outstanding:0,amountsValid:true};
      current.invoices += 1;
      if (invoice.status !== 'Draft' && invoice.status !== 'Cancelled') {
        if(Number.isFinite(invoice.amount)){current.billed+=invoice.amount;}else current.amountsValid=false;
        if(isAwaitingPaymentInvoiceStatus(invoice.status)){if(Number.isFinite(invoice.outstanding_amount)){current.outstanding+=invoice.outstanding_amount;}else current.amountsValid=false;}
      }
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name));
  }, [invoices]);

  // Original 4179 Finance page hierarchy and components. Invoice Pro's
  // authorized server ledger, explicit draft generation and detail workflows
  // stay in the functional handlers above, not in a second visual application.
  const available=!loading&&!error&&summary!==null&&values!==null;
  const readyValue=canGenerateInvoices&&eligibleAvailable&&!jobsLoading&&!generateError?String(uninvoicedJobs.length):null;
  const invoiceCurrency=activeTab==='All'&&available&&new Set(invoices.map(i=>i.currency)).size===1?invoices[0]?.currency??null:null;
  const cash=(value:number|undefined)=>invoiceCurrency&&typeof value==='number'&&Number.isFinite(value)?money(value,invoiceCurrency):null;
  const overdueRows=invoices.filter(i=>i.status==='Overdue');
  const overdue=invoiceCurrency&&activeTab==='All'&&available&&overdueRows.length===counts.Overdue&&overdueRows.every(i=>Number.isFinite(i.outstanding_amount))?money(overdueRows.reduce((sum,i)=>sum+i.outstanding_amount,0),invoiceCurrency):null;
  const ageingRows=invoiceCurrency&&activeTab==='All'&&available&&invoices.length===counts.All?openInvoiceAgeingRows(invoices):null;
  const ageing=ageingRows?Object.entries(AGING_BUCKET_LABELS).map(([key,label])=>({label,value:ageingRows.filter(i=>invoiceAgingBucket(i.due_date,i.outstanding_amount)===key).reduce((sum,i)=>sum+i.outstanding_amount,0)})):null;
  const tabs=[{id:'dashboard',label:'Dashboard',active:section==='dashboard',onSelect:()=>selectSection('dashboard')},
    {id:'invoices',label:'Invoices',active:section==='register',onSelect:()=>selectSection('register','All')},
    ...(financeView==='receivables'?[{id:'ready',label:'Ready To Invoice',active:section==='ready',onSelect:()=>selectSection('ready')}]:[]),


    {id:'accounts',label:financeView==='payables'?'Suppliers':'Customers',active:section==='customers',onSelect:()=>selectSection('customers','All')},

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
    {key:'billed',header:'Billed',align:'right',sortValue:c=>c.billed,cell:c=>c.amountsValid?money(c.billed,c.currency):'Unavailable'},
    {key:'outstanding',header:'Outstanding',align:'right',sortValue:c=>c.outstanding,cell:c=>c.amountsValid?money(c.outstanding,c.currency):'Unavailable'}
  ];
  const shown=invoices.filter(i=>[i.invoice_number,i.client_name,i.job_id,i.job_ref,i.status,i.payment_status].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const facts=[['Gross invoiced',cash(values?.issuedGross)],['Net',cash(values?.issuedNet)],['VAT',cash(values?.issuedVat)],['Recorded paid',cash(values?.paid)],['Outstanding',cash(values?.issuedOutstanding)]];
  const exportLedger=()=>({filename:'xdrive-owner-'+financeView+'-ledger',title:financeView==='payables'?'Purchase invoices':'Sales invoices',header:['Invoice','Counterparty','Job','Issued','Due','Currency','Net','VAT','Total','Paid','Outstanding','Invoice state','Payment state'],rows:shown.map(i=>[i.invoice_number,i.client_name,i.job_ref,i.invoice_date,i.due_date,i.currency,i.net_amount,i.vat_amount,i.amount,i.paid_amount,i.outstanding_amount,i.status,i.payment_status])});
  const registerPanel=<Panel title={financeView==='payables'?'Accounts Payable':'Accounts Receivable'} actions={<Button variant="secondary" size="sm" onClick={()=>void loadInvoices()} disabled={loading}>Refresh</Button>}>
            <TableToolbar<FinanceRegisterFilter> search={search} onSearch={setSearch} placeholder="Invoice, customer or job" value={activeTab} onChange={setActiveTab} filters={STATUS_TABS.map(tab=>({value:tab.id,label:tab.label,count:available&&tab.id!=='AwaitingPayment'?counts[tab.id]:undefined}))}/>
            <DataTable rows={shown} columns={invoiceColumns} rowKey={i=>i.id} onRowClick={openInvoice} emptyTitle={loading?'Loading invoices':error?'Invoice register unavailable':'No invoices in this view'}/>
          </Panel>;
  return (
    <ProtectedRoute allowedRoles={['driver', 'company_admin', 'owner']}>
      <div className="hercules-original-surface" data-testid="hercules-driver-finance" data-owner-finance={isOwnerDriver?"true":undefined}>
        <PageContainer>
          <PageHeader eyebrow="Business" title="Finance and Invoicing"
            description="Recorded XDrive invoices, balances and settlement for the loaded register; open an invoice to review, send or pay through its authorized workflow."
            actions={<><Button variant="secondary" onClick={()=>selectSection('statements','All')}>Statement</Button><ExportMenu ariaLabel="Export ledger" table={exportLedger} disabled={loading||!available||shown.length===0}/>{canGenerateInvoices&&<Button variant="commercial" onClick={()=>selectSection('ready')}>Create invoice</Button>}</>}
            toolbar={<><div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Ledger">{(['receivables','payables'] as const).map(view=><button type="button" key={view} aria-pressed={financeView===view} onClick={()=>{if(view!==financeView){selectSection('dashboard','All');router.push(view==='payables'?'/driver/finance?view=payables':'/driver/finance');}}} className={financeView===view?'cursor-pointer rounded-md bg-card px-3 py-1.5 text-xs font-medium shadow-sm':'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground'}>{view==='receivables'?'Sales invoices':'Purchase invoices'}</button>)}</div><div className="flex flex-wrap gap-2" role="tablist" aria-label="Finance views">{tabs.map(t=><Button key={t.id} size="sm" role="tab" aria-selected={t.active} variant={t.active?'default':'secondary'} onClick={t.onSelect}>{t.label}</Button>)}</div></>}
          />
          {error&&<Alert variant="destructive">{error}</Alert>}{generateError&&<Alert variant="destructive">{generateError}</Alert>}
          <FinanceKpiGrid>
            <KpiCard label={financeView==='receivables'?'Ready to invoice':'Draft invoices'} value={financeView==='receivables'?readyValue:available?String(counts.Draft):null} icon={Receipt} tone="info" hint={financeView==='receivables'?'POD-complete jobs':'Not yet issued'}/>
            <KpiCard label={financeView==='receivables'?'Receivable':'Payable'} value={cash(values?.issuedOutstanding)} icon={FileClock}/>
            <KpiCard label="Overdue" value={overdue} icon={AlertTriangle} tone="danger" hint={available?String(counts.Overdue)+' recorded invoices':undefined}/>
            <KpiCard label="Payments recorded" value={cash(values?.paid)} icon={Banknote} tone="success" hint="Partial settlements included"/>
            <KpiCard label="Net VAT position" value={null} icon={Landmark} tone="accent" hint="No VAT return period set"/>
          </FinanceKpiGrid>
          {available&&!invoiceCurrency?<p role="status" className="text-sm text-muted-foreground">Combined amounts are unavailable for filtered, mixed-currency or unknown-currency records. Each invoice retains its recorded currency.</p>:null}
          {section==='dashboard'&&<FinanceRegisterLayout register={registerPanel} sidebar={<>
            <FinanceAgeingPanel rows={ageing?.map(item=>({bucket:item.label,amount:item.value}))??null} currency={invoiceCurrency} description="Loaded open invoices, days past due" />
            <Panel title={financeView==='receivables'?'Receivables flow':'Payables flow'} bodyClassName="space-y-2 p-4 text-sm">
              <dl className="space-y-3">{facts.map(([label,value])=><div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value??'Unavailable'}</dd></div>)}</dl>
            </Panel>
            <Panel title="What needs you" bodyClassName="space-y-3 p-4">
              <p className="flex items-center gap-2 text-sm"><AlertTriangle className="size-4"/>{available?counts.Overdue+counts.Disputed===0?'No finance items need your attention.':counts.Overdue+' overdue · '+counts.Disputed+' disputed':'Finance attention unavailable.'}</p>
              <div className="flex flex-wrap gap-2">{canGenerateInvoices&&<Button variant="commercial" onClick={()=>selectSection('ready')}>Create invoice</Button>}<Button variant="secondary" onClick={()=>selectSection('customers','All')}>{financeView==='payables'?'Suppliers':'Customers'}</Button><Button variant="secondary" onClick={()=>selectSection('statements','All')}>Statements</Button></div>
            </Panel>
          </>} />}
          {section==='ready'&&financeView==='receivables'&&<Panel title="POD-complete jobs: create or open invoice" actions={<Button variant="secondary" size="sm" onClick={()=>void loadEligibleJobs()} disabled={jobsLoading}>Refresh</Button>}>
            <DataTable rows={eligibleJobs} columns={eligibleColumns} rowKey={j=>j.id} emptyTitle={jobsLoading?'Loading completed jobs':generateError?'Eligible jobs unavailable':'No eligible invoices'} />
          </Panel>}
          {section==='customers'&&<Panel title={financeView==='payables'?'Suppliers':'Customers'}><DataTable rows={customers} columns={customerColumns} rowKey={c=>c.name+'|'+c.currency} emptyTitle={loading?'Loading accounts':'No account activity yet'}/></Panel>}
          {section==='payments'&&isOwnerDriver&&<OwnerPaymentReports key={financeView} view={financeView}/>}
          {section==='statements'&&<Panel title="Finance statement" bodyClassName="p-4"><dl className="space-y-3">{facts.map(([label,value])=><div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value??'Unavailable'}</dd></div>)}</dl></Panel>}
          {section==='register'&&registerPanel}
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

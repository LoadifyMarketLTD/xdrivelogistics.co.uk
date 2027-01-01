'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { COMPANY_CONFIG } from '../../config/company';
import { useAuth } from '../../components/AuthContext';
import type { InvoiceData } from '../../components/InvoiceTemplate';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import {
  loadInvoicesWithSchemaCompat,
  resolveInvoiceClientName,
} from '../../../lib/supabaseSchemaCompat';
import {
  toCanonicalInvoiceDisplayStatus,
  toCanonicalInvoiceStatusWithDueDate,
  toCanonicalPaymentStatus,
  type CanonicalInvoiceStatus,
} from '../../../lib/invoiceStatus';
import { Receipt, FileClock, AlertTriangle, Banknote } from 'lucide-react';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import type {Tone} from '../../components/workspace/hercules/original/lib/status';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
type InvoiceListItem = InvoiceData & { jobId: string | null; paymentStatus: string | null };
type InvoiceFilter = 'All' | CanonicalInvoiceStatus;

const FILTERS: InvoiceFilter[] = ['All', 'Draft', 'Sent', 'Overdue', 'Paid', 'Disputed', 'Cancelled'];
const INVOICES_PER_PAGE = 25;

function dbToInvoiceData(row: Record<string, unknown>, fallbackId: string): InvoiceListItem {
  const invoiceDate = typeof row.invoice_date === 'string'
    ? row.invoice_date
    : typeof row.created_at === 'string'
      ? row.created_at
      : new Date().toISOString();
  const dueDate = typeof row.due_date === 'string' ? row.due_date : invoiceDate;
  const paymentTerms = row.payment_terms === 'Pay now' || row.payment_terms === '30 days' ? row.payment_terms : '14 days';
  const status = toCanonicalInvoiceDisplayStatus(
    typeof row.status === 'string' ? row.status : null,
    dueDate,
    typeof row.payment_status === 'string' ? row.payment_status : null,
  );

  return {
    id: typeof row.id === 'string' ? row.id : fallbackId,
    invoiceNumber: typeof row.invoice_number === 'string' ? row.invoice_number : `Invoice-${fallbackId.slice(0, 8)}`,
    jobRef: typeof row.job_ref === 'string' ? row.job_ref : '',
    date: invoiceDate,
    dueDate,
    status,
    clientName: resolveInvoiceClientName(row) ?? 'Client pending',
    clientAddress: typeof row.client_address === 'string' ? row.client_address : '',
    clientEmail: typeof row.client_email === 'string' ? row.client_email : '',
    pickupLocation: typeof row.pickup_location === 'string' ? row.pickup_location : '',
    pickupDateTime: typeof row.pickup_datetime === 'string' ? row.pickup_datetime : '',
    deliveryLocation: typeof row.delivery_location === 'string' ? row.delivery_location : '',
    deliveryDateTime: typeof row.delivery_datetime === 'string' ? row.delivery_datetime : '',
    deliveryRecipient: typeof row.delivery_recipient === 'string' ? row.delivery_recipient : '',
    serviceDescription: typeof row.service_description === 'string' ? row.service_description : '',
    amount: Number(row.amount ?? 0),
    netAmount: Number(row.net_amount ?? row.amount ?? 0),
    vatAmount: Number(row.vat_amount ?? 0),
    vatRate: row.vat_rate === 5 || row.vat_rate === 20 ? row.vat_rate : 0,
    paymentTerms,
    lateFee: COMPANY_CONFIG.payment.lateFeeNote,
    podPhotos: Array.isArray(row.pod_photos) ? row.pod_photos as string[] : undefined,
    signature: typeof row.signature === 'string' ? row.signature : undefined,
    recipientName: typeof row.recipient_name === 'string' ? row.recipient_name : undefined,
    jobId: typeof row.job_id === 'string' ? row.job_id : null,
    paymentStatus: typeof row.payment_status === 'string' ? row.payment_status : null,
  };
}

function money(value: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Number.isFinite(value) ? value : 0);
}

function date(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Not set' : parsed.toLocaleDateString('en-GB');
}

function statusTone(status: CanonicalInvoiceStatus): Tone {
  if (status === 'Paid') return 'success';
  if (status === 'Overdue') return 'danger';
  if (status === 'Disputed') return 'warning';
  if (status === 'Draft') return 'warning';
  if (status === 'Sent') return 'primary';
  return 'neutral';
}

export default function InvoicesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvoiceFilter>('All');

  const loadRequestRef = useRef(0);

  const loadInvoices = async () => {
    const requestId = ++loadRequestRef.current;
    setLoading(true);
    setLoadError('');

    if (!isSupabaseConfigured || !companyId) {
      if (requestId === loadRequestRef.current) {
        setInvoices([]);
        setLoading(false);
      }
      return;
    }

    const activeColumns = [
      'id', 'company_id', 'created_by', 'invoice_number', 'job_ref', 'job_id', 'invoice_date', 'due_date', 'status', 'payment_status',
      'client_name', 'client_address', 'client_email', 'pickup_location', 'pickup_datetime', 'delivery_location',
      'delivery_datetime', 'delivery_recipient', 'service_description', 'amount', 'net_amount', 'vat_amount',
      'vat_rate', 'currency', 'payment_terms', 'late_fee', 'pod_photos', 'signature', 'recipient_name', 'created_at', 'updated_at',
    ];
    const { rows, error: queryError } = await loadInvoicesWithSchemaCompat(supabase, companyId, activeColumns);
    if (requestId !== loadRequestRef.current) return;

    if (!queryError) {
      setInvoices(rows.map((row, index) => {
        const invoice = dbToInvoiceData(row, `invoice-${index}`);
        return { ...invoice, status: toCanonicalInvoiceStatusWithDueDate(invoice.status, invoice.dueDate) };
      }));
    } else {
      setInvoices([]);
      setLoadError(queryError.message ?? 'Failed to load invoices.');
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadInvoices();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((filter) => [
    filter,
    filter === 'All' ? invoices.length : invoices.filter((invoice) => invoice.status === filter).length,
  ])) as Record<InvoiceFilter, number>, [invoices]);

  const totals = useMemo(() => {
    const unpaid = invoices.filter((invoice) => toCanonicalPaymentStatus(invoice.paymentStatus) !== 'paid' && !['Cancelled', 'Paid'].includes(invoice.status));
    const overdue = invoices.filter((invoice) => invoice.status === 'Overdue');
    const paid = invoices.filter((invoice) => invoice.status === 'Paid' || toCanonicalPaymentStatus(invoice.paymentStatus) === 'paid');
    return {
      outstanding: unpaid.reduce((sum, invoice) => sum + invoice.amount, 0),
      overdue: overdue.reduce((sum, invoice) => sum + invoice.amount, 0),
      paid: paid.reduce((sum, invoice) => sum + invoice.amount, 0),
    };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return invoices.filter((invoice) => {
      const matchesSearch = !needle || [invoice.invoiceNumber, invoice.jobRef, invoice.clientName].join(' ').toLowerCase().includes(needle);
      const matchesStatus = statusFilter === 'All' || invoice.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [invoices, searchTerm, statusFilter]);

  const available = !loading && !loadError && isSupabaseConfigured && !!companyId;
  const columns: Column<InvoiceListItem>[] = [
    {key:'invoice',header:'Invoice',cell:i=><span className="font-mono text-xs font-medium">{i.invoiceNumber}</span>,sortValue:i=>i.invoiceNumber},
    {key:'job',header:'Job ref',cell:i=>i.jobRef || 'Not recorded'},
    {key:'client',header:'Client',cell:i=>i.clientName,sortValue:i=>i.clientName},
    {key:'issued',header:'Issued',cell:i=>date(i.date),sortValue:i=>i.date,className:'max-md:hidden'},
    {key:'due',header:'Due',cell:i=>date(i.dueDate),sortValue:i=>i.dueDate},
    {key:'net',header:'Net',align:'right',cell:i=>money(i.netAmount),className:'max-lg:hidden'},
    {key:'vat',header:'VAT',align:'right',cell:i=>money(i.vatAmount),className:'max-xl:hidden'},
    {key:'amount',header:'Total',align:'right',cell:i=><strong>{money(i.amount)}</strong>,sortValue:i=>i.amount},
    {key:'status',header:'Status',cell:i=><StatusBadge tone={statusTone(i.status)}>{i.status}</StatusBadge>},
    {key:'actions',header:'Action',cell:i=><div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" onClick={()=>router.push('/admin/invoices/'+i.id)}>View</Button>{toCanonicalPaymentStatus(i.paymentStatus)!=='paid' && !['Cancelled','Draft'].includes(i.status)&&<Button size="sm" variant="secondary" onClick={()=>router.push('/admin/invoices/'+i.id)}>Record Payment</Button>}</div>},
  ];
  return <ProtectedRoute><div className="hercules-original-surface" data-hercules-invoice-register><PageContainer>
    <PageHeader eyebrow="Business" title="Invoices" description="Sales invoices and receivables. Record payments in the invoice detail screen." actions={<><Button variant="secondary" disabled={loading} onClick={()=>void loadInvoices()}>Refresh</Button><Button onClick={()=>router.push('/admin/invoices/new')}>Create Invoice</Button></>}/>
    {loadError && <AlertBanner tone="danger">{loadError}</AlertBanner>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button type="button" className={"rounded-xl text-left "+(statusFilter==="Draft"?"ring-2 ring-primary":"")} aria-pressed={statusFilter==="Draft"} onClick={()=>setStatusFilter("Draft")}><KpiCard label="Draft" value={available?String(counts.Draft):null} icon={Receipt}/></button>
      <KpiCard label="Outstanding" value={available?money(totals.outstanding):null} icon={FileClock}/>
      <button type="button" className={"rounded-xl text-left "+(statusFilter==="Overdue"?"ring-2 ring-primary":"")} aria-pressed={statusFilter==="Overdue"} onClick={()=>setStatusFilter("Overdue")}><KpiCard label="Overdue" value={available?money(totals.overdue):null} icon={AlertTriangle} tone="danger"/></button>
      <button type="button" className={"rounded-xl text-left "+(statusFilter==="Paid"?"ring-2 ring-primary":"")} aria-pressed={statusFilter==="Paid"} onClick={()=>setStatusFilter("Paid")}><KpiCard label="Collected" value={available?money(totals.paid):null} icon={Banknote} tone="success"/></button>
    </div>
    <Panel>
      <TableToolbar search={searchTerm} onSearch={setSearchTerm} placeholder="Invoice, job ref or client" value={statusFilter} onChange={setStatusFilter} filters={FILTERS.map(f=>({value:f,label:f==='Sent'?'Awaiting Payment':f,count:available?counts[f]:null}))}>{searchTerm&&<Button size="sm" variant="secondary" onClick={()=>setSearchTerm('')}>Clear</Button>}</TableToolbar>
      {loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading invoices...</p>:<DataTable rows={filteredInvoices} columns={columns} rowKey={i=>i.id} pageSize={INVOICES_PER_PAGE} emptyTitle={available?'No invoices in this view':'Invoice data unavailable'} emptyDescription={available?'Try a different search or filter.':'Refresh to retry the connection.'}/>}
    </Panel>
  </PageContainer></div></ProtectedRoute>;
}
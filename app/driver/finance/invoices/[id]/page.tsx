'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../../../components/ProtectedRoute';
import { useAuth } from '../../../../components/AuthContext';
import PageContainer from '../../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../../components/workspace/hercules/original/components/panel';
import { Input } from '../../../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../../../components/workspace/hercules/original/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '../../../../components/workspace/hercules/original/components/ui/native-select';
import '../../../../components/workspace/hercules/original/hercules-source-scoped.css';
import DriverInvoiceEmailPanel from './DriverInvoiceEmailPanel';
import { supabase, isSupabaseConfigured } from '../../../../../lib/supabaseClient';
import {
  toCanonicalInvoiceStatusWithDueDate,
  toCanonicalPaymentStatus,
  type CanonicalInvoiceStatus,
  type CanonicalPaymentStatus,
} from '../../../../../lib/invoiceStatus';
import { ActionButton, AlertBanner, EmptyState, StatusBadge } from '../../../../components/workspace/WorkspaceUI';
import { invoiceSignedGrossAmount } from '../../../../../lib/brokerFinance';

type InvoiceStatus = CanonicalInvoiceStatus;
type InvoiceDetail = {
  id: string;
  invoice_number: string;
  job_ref: string;
  job_id: string | null;
  invoice_date: string;
  due_date: string;
  status: InvoiceStatus;
  payment_status: CanonicalPaymentStatus;
  client_name: string;
  client_address: string | null;
  client_email: string | null;
  pickup_location: string | null;
  pickup_datetime: string | null;
  delivery_location: string | null;
  delivery_datetime: string | null;
  service_description: string | null;
  amount: number;
  net_amount: number;
  vat_amount: number;
  vat_rate: number;
  currency: string;
  payment_terms: string;
  submitted_at: string | null;
  approved_at: string | null;
  disputed_at: string | null;
  paid_at: string | null;
  document_type: 'invoice' | 'supplementary' | 'credit_note';
  parent_invoice_id: string | null;
  adjustment_reason: string | null;
  created_at: string;
};
type StatusHistoryItem = { id: string; from_status: string | null; to_status: string; note: string | null; changed_at: string };
type PaymentRecord = { id: string; amount: number; currency: string; paid_at: string; settlement_method: string; external_reference: string | null; note: string | null };
type DisputeRecord = { id: string; reason: string; details: string | null; status: string; resolution_note: string | null; created_at: string; resolved_at: string | null };
type DocumentRecord = { id: string; doc_type: string; file_url: string; file_name: string | null; file_size_bytes: number | null; created_at: string };

const fmtCurrency = (amount: number, currency = 'GBP') => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(Number(amount ?? 0));
const fmtDate = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmtDateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function displayServiceDescription(value: string | null) {
  const raw = value?.trim() ?? '';
  if (!raw) return 'Transport service';
  if (!raw.startsWith('{') && !raw.startsWith('[')) return raw;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const vehicle = typeof parsed.vehicle === 'string' ? parsed.vehicle.trim() : '';
    const cargo = typeof parsed.cargo === 'string' ? parsed.cargo.trim() : '';
    return ['Transport service', vehicle, cargo].filter(Boolean).join(' · ');
  } catch {
    return 'Transport service';
  }
}

function invoiceTone(status: InvoiceStatus): 'green' | 'blue' | 'orange' | 'red' | 'grey' | 'purple' {
  if (status === 'Paid') return 'green';
  if (status === 'Sent') return 'blue';
  if (status === 'Overdue') return 'red';
  if (status === 'Disputed') return 'purple';
  if (status === 'Cancelled') return 'grey';
  return 'orange';
}

function paymentTone(status: CanonicalPaymentStatus): 'green' | 'blue' | 'orange' | 'red' | 'grey' | 'purple' {
  if (status === 'paid') return 'green';
  if (status === 'partially_paid') return 'blue';
  if (status === 'overdue') return 'red';
  if (status === 'disputed') return 'purple';
  if (status === 'refunded') return 'grey';
  return 'orange';
}

export default function DriverInvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { user } = useAuth();
  const financeOperator = ['owner', 'admin', 'dispatcher', 'finance'].includes(String(user?.membershipRole ?? ''));
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryItem[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showAdjustmentForm, setShowAdjustmentForm] = useState(false);
  const [adjustmentType, setAdjustmentType] = useState<'supplementary' | 'credit_note'>('supplementary');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [adjustmentWorking, setAdjustmentWorking] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [openingDispute, setOpeningDispute] = useState(false);
  const [disputeError, setDisputeError] = useState('');

  const [showDocForm, setShowDocForm] = useState(false);
  const [docUrl, setDocUrl] = useState('');
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState<'invoice_pdf' | 'pod_photo' | 'pod_signature' | 'other'>('invoice_pdf');
  const [savingDoc, setSavingDoc] = useState(false);
  const [docError, setDocError] = useState('');

  useEffect(() => { void params.then((resolved) => setInvoiceId(resolved.id)); }, [params]);

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  };

  const loadDetail = useCallback(async () => {
    if (!isSupabaseConfigured || !invoiceId) return;
    setLoading(true);
    setLoadError('');
    const token = await getToken();
    if (!token) {
      setLoadError('Your session has expired. Please sign in again.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`/api/driver/finance/invoices/${invoiceId}`, { headers: { Authorization: `Bearer ${token}` } });
      const payload = (await response.json().catch(() => ({}))) as {
        invoice?: Omit<InvoiceDetail, 'status' | 'payment_status'> & { status: string; payment_status: string | null };
        statusHistory?: StatusHistoryItem[];
        payments?: PaymentRecord[];
        disputes?: DisputeRecord[];
        documents?: DocumentRecord[];
        error?: string;
      };
      if (!response.ok || !payload.invoice) throw new Error(payload.error ?? 'Failed to load invoice.');
      setInvoice({
        ...payload.invoice,
        status: toCanonicalInvoiceStatusWithDueDate(payload.invoice.status, payload.invoice.due_date),
        payment_status: toCanonicalPaymentStatus(payload.invoice.payment_status),
      });
      setStatusHistory(payload.statusHistory ?? []);
      setPayments(payload.payments ?? []);
      setDisputes(payload.disputes ?? []);
      setDocuments(payload.documents ?? []);
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : 'Failed to load invoice.');
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => { void loadDetail(); }, [loadDetail]);

  const handleRecordPayment = async () => {
    if (!financeOperator || !invoiceId || !payAmount || Number(payAmount) <= 0) return;
    setRecordingPayment(true);
    setPaymentError('');
    const token = await getToken();
    if (!token) { setRecordingPayment(false); return; }
    const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/payment-history`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Number(payAmount), settlement_method: payMethod, external_reference: payRef || null, note: payNote || null, idempotency_key: crypto.randomUUID() }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      setPaymentError(payload.error ?? 'Failed to record payment.');
    } else {
      setShowPaymentForm(false);
      setPayAmount(''); setPayMethod('bank_transfer'); setPayRef(''); setPayNote('');
      await loadDetail();
    }
    setRecordingPayment(false);
  };

  const handleCreateAdjustment = async () => {
    if (!financeOperator || !invoiceId || !invoice || adjustmentWorking) return;
    const amount = Number(adjustmentAmount);
    const reason = adjustmentReason.trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      setAdjustmentError('Enter a valid adjustment amount greater than zero.');
      return;
    }
    if (reason.length < 5) {
      setAdjustmentError('Enter a clear adjustment reason of at least 5 characters.');
      return;
    }

    setAdjustmentWorking(true);
    setAdjustmentError('');
    const token = await getToken();
    if (!token) {
      setAdjustmentError('Your session has expired. Sign in again.');
      setAdjustmentWorking(false);
      return;
    }

    const response = await fetch(`/api/admin/invoices/${invoiceId}/adjustments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentType: adjustmentType, amount, reason }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string; invoice?: { id?: string } };
    if (!response.ok || !payload.invoice?.id) {
      setAdjustmentError(payload.error ?? 'Invoice adjustment could not be created.');
      setAdjustmentWorking(false);
      return;
    }

    setAdjustmentWorking(false);
    setShowAdjustmentForm(false);
    setAdjustmentAmount('');
    setAdjustmentReason('');
    router.push(`/driver/finance/invoices/${payload.invoice.id}`);
  };

  const handleOpenDispute = async () => {
    if (!invoiceId || !disputeReason.trim()) return;
    setOpeningDispute(true);
    setDisputeError('');
    const token = await getToken();
    if (!token) { setOpeningDispute(false); return; }
    const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/disputes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: disputeReason.trim(), details: disputeDetails.trim() || null }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      setDisputeError(payload.error ?? 'Failed to open dispute.');
    } else {
      setShowDisputeForm(false); setDisputeReason(''); setDisputeDetails('');
      await loadDetail();
    }
    setOpeningDispute(false);
  };

  const handleSaveDoc = async () => {
    if (!invoiceId || !docUrl.trim()) return;
    setSavingDoc(true);
    setDocError('');
    const token = await getToken();
    if (!token) { setSavingDoc(false); return; }
    const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ doc_type: docType, file_url: docUrl.trim(), file_name: docName.trim() || null }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      setDocError(payload.error ?? 'Failed to save document.');
    } else {
      setShowDocForm(false); setDocUrl(''); setDocName(''); setDocType('invoice_pdf');
      await loadDetail();
    }
    setSavingDoc(false);
  };

  const totalPaid = useMemo(() => payments.reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0), [payments]);
  const signedInvoiceAmount = invoice ? invoiceSignedGrossAmount(invoice) : 0;
  const balance = invoice ? (invoice.document_type === 'credit_note' ? 0 : Math.max(0, Number(invoice.amount) - totalPaid)) : 0;

  if (loading || !invoiceId) {
    return <ProtectedRoute allowedRoles={['driver', 'company_admin', 'owner']}><div className="hercules-original-surface"><PageContainer><div className="p-4"><EmptyState compact title="Loading invoice…" /></div></PageContainer></div></ProtectedRoute>;
  }

  if (loadError || !invoice) {
    return (
      <ProtectedRoute allowedRoles={['driver', 'company_admin', 'owner']}>
        <div className="hercules-original-surface"><PageContainer><PageHeader eyebrow="Business" title="Invoice details" actions={<ActionButton tone="secondary" onClick={() => router.push('/driver/finance')}>← Finance</ActionButton>}/>
          <AlertBanner tone="danger">{loadError || 'Invoice not found.'}</AlertBanner>
        </PageContainer></div>
      </ProtectedRoute>
    );
  }

  const summary = (
    <section aria-label="Invoice summary"><Panel>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Invoice Summary</strong></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Invoice</span><strong>{invoice.invoice_number}</strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Document</span><strong><StatusBadge value={invoice.document_type === 'credit_note' ? 'Credit note' : invoice.document_type === 'supplementary' ? 'Supplementary invoice' : 'Invoice'} tone={invoice.document_type === 'credit_note' ? 'purple' : invoice.document_type === 'supplementary' ? 'orange' : 'blue'} /></strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Invoice state</span><strong><StatusBadge value={invoice.status} tone={invoiceTone(invoice.status)} /></strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Payment</span><strong><StatusBadge value={invoice.payment_status.replace(/_/g, ' ')} tone={paymentTone(invoice.payment_status)} /></strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Total</span><strong>{fmtCurrency(signedInvoiceAmount, invoice.currency)}</strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Received</span><strong>{fmtCurrency(totalPaid, invoice.currency)}</strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Outstanding</span><strong>{fmtCurrency(balance, invoice.currency)}</strong></div>
        <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Due</span><strong>{fmtDate(invoice.due_date)}</strong></div>
      </div>
      <div className="flex flex-wrap gap-2" style={{ marginTop: 8 }}>
        {financeOperator && invoice.status === 'Draft' && <ActionButton tone="secondary" onClick={() => router.push(`/driver/finance/invoices/${invoice.id}/edit`)}>Edit draft</ActionButton>}
        {financeOperator && !['Draft', 'Cancelled'].includes(invoice.status) && invoice.document_type !== 'credit_note' && <ActionButton tone="secondary" onClick={() => { setShowAdjustmentForm((value) => !value); setAdjustmentType(invoice.document_type === 'supplementary' ? 'credit_note' : 'supplementary'); }}>{showAdjustmentForm ? 'Close adjustment' : 'Supplementary / Credit Note'}</ActionButton>}
        <ActionButton tone="secondary" onClick={() => router.push('/driver/finance')}>← Finance</ActionButton>
      </div>
    </Panel></section>
  );

  return (
    <ProtectedRoute allowedRoles={['driver', 'company_admin', 'owner']}>
      <div className="hercules-original-surface" data-hercules-driver-invoice-detail><PageContainer><PageHeader eyebrow="Business" title={invoice.invoice_number} description="Invoice and recorded settlement details" actions={<ActionButton tone="secondary" onClick={() => void loadDetail()}>Refresh</ActionButton>}/>
        <div className="space-y-4" style={{ display: 'grid', gap: 8, width: '100%' }}>
          {summary}
          {showAdjustmentForm && financeOperator && invoice.document_type !== 'credit_note' && (
            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Create invoice adjustment</strong></div>
              {adjustmentError && <AlertBanner tone="danger">{adjustmentError}</AlertBanner>}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-sm">Document type<NativeSelect value={adjustmentType} onChange={(event) => setAdjustmentType(event.target.value as 'supplementary' | 'credit_note')}>{invoice.document_type === 'invoice' ? <NativeSelectOption value="supplementary">Supplementary invoice</NativeSelectOption> : null}<NativeSelectOption value="credit_note">Credit note</NativeSelectOption></NativeSelect></label>
                <label className="flex flex-col gap-1 text-sm">Gross amount (£)<Input type="number" min="0.01" step="0.01" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} /></label>
                <label className="flex flex-col gap-1 text-sm" style={{ gridColumn: '1 / -1' }}>Reason<Textarea value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} placeholder="Explain the additional charge or credit clearly." /></label>
              </div>
              <div className="flex flex-wrap gap-2"><ActionButton tone="primary" disabled={adjustmentWorking || Number(adjustmentAmount) <= 0 || adjustmentReason.trim().length < 5} onClick={() => void handleCreateAdjustment()}>{adjustmentWorking ? 'Creating…' : `Create ${adjustmentType === 'credit_note' ? 'Credit Note' : 'Supplementary Invoice'}`}</ActionButton></div>
            </Panel>
          )}
          <main className="space-y-4">
            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Invoice & Booking</strong></div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Client</span><strong>{invoice.client_name}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Client email</span><strong>{invoice.client_email ?? '—'}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Job ref</span><strong>{invoice.job_ref}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Invoice date</span><strong>{fmtDate(invoice.invoice_date)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Due date</span><strong>{fmtDate(invoice.due_date)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Terms</span><strong>{invoice.payment_terms || '—'}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Net</span><strong>{fmtCurrency(invoice.net_amount, invoice.currency)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>VAT</span><strong>{fmtCurrency(invoice.vat_amount, invoice.currency)} ({invoice.vat_rate}%)</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Route</span><strong>{invoice.pickup_location ?? 'Collection'} → {invoice.delivery_location ?? 'Delivery'}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Service</span><strong>{displayServiceDescription(invoice.service_description)}</strong></div>
                {invoice.document_type !== 'invoice' && <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Adjustment reason</span><strong>{invoice.adjustment_reason ?? 'Adjustment reason recorded'}</strong></div>}
                {invoice.parent_invoice_id && <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Parent invoice</span><strong>{invoice.parent_invoice_id.slice(0, 8).toUpperCase()}</strong></div>}
              </div>
            </Panel>

            {financeOperator && (
              <DriverInvoiceEmailPanel
                invoiceId={invoiceId}
                invoice={{ invoiceNumber: invoice.invoice_number, jobReference: invoice.job_ref, hasJob: Boolean(invoice.job_id), clientName: invoice.client_name, clientEmail: invoice.client_email, invoiceDate: invoice.invoice_date, amount: signedInvoiceAmount, currency: invoice.currency, status: invoice.status }}
                onSent={loadDetail}
              />
            )}

            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Payment</strong></div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Invoice total</span><strong>{fmtCurrency(signedInvoiceAmount, invoice.currency)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Total received</span><strong>{fmtCurrency(totalPaid, invoice.currency)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Outstanding</span><strong>{fmtCurrency(balance, invoice.currency)}</strong></div>
                <div className="min-w-0 rounded-lg border p-3 flex flex-col gap-1 text-sm"><span>Payment status</span><strong><StatusBadge value={invoice.payment_status.replace(/_/g, ' ')} tone={paymentTone(invoice.payment_status)} /></strong></div>
              </div>
              {financeOperator && invoice.document_type !== 'credit_note' && !['paid', 'refunded'].includes(invoice.payment_status) && (
                <div className="flex flex-wrap gap-2" style={{ marginTop: 5 }}><ActionButton tone="secondary" onClick={() => setShowPaymentForm((value) => !value)}>{showPaymentForm ? 'Cancel' : '+ Record Payment'}</ActionButton></div>
              )}
              {showPaymentForm && financeOperator && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" style={{ marginTop: 5 }}>
                  {paymentError && <div className="rounded-lg border p-3 text-sm"><strong>Error</strong><span>{paymentError}</span></div>}
                  <label className="flex flex-col gap-1 text-sm">Amount (GBP)<Input type="number" min="0.01" step="0.01" value={payAmount} onChange={(event) => setPayAmount(event.target.value)} /></label>
                  <label className="flex flex-col gap-1 text-sm">Method<NativeSelect value={payMethod} onChange={(event) => setPayMethod(event.target.value)}><NativeSelectOption value="bank_transfer">Bank Transfer</NativeSelectOption><NativeSelectOption value="faster_payments">Faster Payments</NativeSelectOption><NativeSelectOption value="bacs">BACS</NativeSelectOption><NativeSelectOption value="chaps">CHAPS</NativeSelectOption><NativeSelectOption value="cash">Cash</NativeSelectOption><NativeSelectOption value="cheque">Cheque</NativeSelectOption><NativeSelectOption value="card">Card</NativeSelectOption><NativeSelectOption value="paypal">PayPal</NativeSelectOption><NativeSelectOption value="other">Other</NativeSelectOption></NativeSelect></label>
                  <label className="flex flex-col gap-1 text-sm">Reference<Input value={payRef} onChange={(event) => setPayRef(event.target.value)} /></label>
                  <label className="flex flex-col gap-1 text-sm">Note<Input value={payNote} onChange={(event) => setPayNote(event.target.value)} /></label>
                  <div className="flex flex-wrap gap-2"><ActionButton tone="primary" disabled={recordingPayment || !payAmount || Number(payAmount) <= 0} onClick={() => void handleRecordPayment()}>{recordingPayment ? 'Saving…' : 'Save Payment'}</ActionButton></div>
                </div>
              )}
              {payments.length > 0 && <div className="space-y-2" style={{ marginTop: 5 }}>{payments.map((payment) => <div key={payment.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center gap-3 text-sm"><strong>{fmtCurrency(payment.amount, payment.currency)}</strong><span>{payment.settlement_method}</span>{payment.external_reference && <span>Ref: {payment.external_reference}</span>}<span>{fmtDate(payment.paid_at)}</span></div></div>)}</div>}
            </Panel>

            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Status Timeline</strong></div>
              {statusHistory.length === 0 ? <EmptyState compact title="No status history yet" /> : <div className="space-y-3">{statusHistory.map((item) => <div key={item.id} className="flex flex-col gap-1 border-b pb-3 text-sm"><strong>{item.from_status ? `${item.from_status} → ${item.to_status}` : item.to_status}</strong><span>{fmtDateTime(item.changed_at)}</span><span>{item.note ?? 'Invoice status update'}</span></div>)}</div>}
            </Panel>

            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Documents</strong><ActionButton tone="secondary" onClick={() => setShowDocForm((value) => !value)}>{showDocForm ? 'Cancel' : '+ Add Document'}</ActionButton></div>
              {showDocForm && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" style={{ marginTop: 5 }}>
                  {docError && <div className="rounded-lg border p-3 text-sm"><strong>Error</strong><span>{docError}</span></div>}
                  <label className="flex flex-col gap-1 text-sm">Document URL<Input value={docUrl} onChange={(event) => setDocUrl(event.target.value)} placeholder="https://…" /></label>
                  <label className="flex flex-col gap-1 text-sm">File name<Input value={docName} onChange={(event) => setDocName(event.target.value)} /></label>
                  <label className="flex flex-col gap-1 text-sm">Type<NativeSelect value={docType} onChange={(event) => setDocType(event.target.value as typeof docType)}><NativeSelectOption value="invoice_pdf">Invoice PDF</NativeSelectOption><NativeSelectOption value="pod_photo">POD Photo</NativeSelectOption><NativeSelectOption value="pod_signature">POD Signature</NativeSelectOption><NativeSelectOption value="other">Other</NativeSelectOption></NativeSelect></label>
                  <div className="flex flex-wrap gap-2"><ActionButton tone="primary" disabled={savingDoc || !docUrl.trim()} onClick={() => void handleSaveDoc()}>{savingDoc ? 'Saving…' : 'Save Document'}</ActionButton></div>
                </div>
              )}
              {documents.length === 0 ? <EmptyState compact title="No documents attached" /> : <div className="space-y-2" style={{ marginTop: 5 }}>{documents.map((document) => <div key={document.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center gap-3 text-sm"><a href={document.file_url} target="_blank" rel="noopener noreferrer">{document.file_name ?? 'Document'}</a><span>{document.doc_type}</span><span>{fmtDate(document.created_at)}</span></div></div>)}</div>}
            </Panel>

            <Panel bodyClassName="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-sm"><strong>Disputes</strong>{invoice.payment_status !== 'paid' && <ActionButton tone="danger" onClick={() => setShowDisputeForm((value) => !value)}>{showDisputeForm ? 'Cancel' : 'Open Dispute'}</ActionButton>}</div>
              {showDisputeForm && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" style={{ marginTop: 5 }}>
                  {disputeError && <div className="rounded-lg border p-3 text-sm"><strong>Error</strong><span>{disputeError}</span></div>}
                  <label className="flex flex-col gap-1 text-sm">Reason<Input value={disputeReason} onChange={(event) => setDisputeReason(event.target.value)} /></label>
                  <label className="flex flex-col gap-1 text-sm">Details<Textarea value={disputeDetails} onChange={(event) => setDisputeDetails(event.target.value)} /></label>
                  <div className="flex flex-wrap gap-2"><ActionButton tone="danger" disabled={openingDispute || !disputeReason.trim()} onClick={() => void handleOpenDispute()}>{openingDispute ? 'Opening…' : 'Open Dispute'}</ActionButton></div>
                </div>
              )}
              {disputes.length === 0 ? <EmptyState compact title="No disputes raised" /> : <div className="space-y-2" style={{ marginTop: 5 }}>{disputes.map((dispute) => <article key={dispute.id} className="rounded-lg border p-3" data-state={dispute.status}><div className="grid grid-cols-2 gap-3"><div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Reason</span><strong className="font-medium">{dispute.reason}</strong><span className="text-xs text-muted-foreground">{dispute.details ?? 'No additional detail'}</span></div><div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Opened</span><strong className="font-medium">{fmtDateTime(dispute.created_at)}</strong><span className="text-xs text-muted-foreground">{dispute.resolved_at ? `Resolved ${fmtDate(dispute.resolved_at)}` : 'Open'}</span></div><div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Resolution</span><strong className="font-medium">{dispute.resolution_note ?? '—'}</strong></div><div className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">Status</span><strong className="font-medium"><StatusBadge value={dispute.status} tone={dispute.status === 'resolved' ? 'green' : 'red'} /></strong></div></div></article>)}</div>}
            </Panel>
          </main>
        </div>
      </PageContainer></div>
    </ProtectedRoute>
  );
}

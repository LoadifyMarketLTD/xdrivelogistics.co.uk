'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../../../../components/ProtectedRoute';
import PageContainer from '../../../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../../../components/workspace/hercules/original/components/panel';
import { Button } from '../../../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../../../../components/workspace/hercules/original/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '../../../../../components/workspace/hercules/original/components/ui/native-select';
import { Alert } from '../../../../../components/workspace/hercules/original/components/ui/alert';
import '../../../../../components/workspace/hercules/original/hercules-source-scoped.css';
import { supabase } from '../../../../../../lib/supabaseClient';
import { toCanonicalInvoiceStatus } from '../../../../../../lib/invoiceStatus';

type InvoiceDraft = {
  id: string;
  invoice_number: string;
  job_ref: string;
  invoice_date: string;
  due_date: string;
  status: string;
  invoice_origin: string | null;
  client_name: string;
  client_email: string | null;
  client_address: string | null;
  service_description: string | null;
  net_amount: number;
  vat_amount: number;
  vat_rate: number;
  amount: number;
  currency: string;
  payment_terms: string;
};

const money = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

export default function DriverInvoiceEditPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [invoiceId, setInvoiceId] = useState('');
  const [invoice, setInvoice] = useState<InvoiceDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [netAmount, setNetAmount] = useState('');
  const [vatRate, setVatRate] = useState('20');

  useEffect(() => { void params.then(({ id }) => setInvoiceId(id)); }, [params]);

  const marketplace = useMemo(
    () => String(invoice?.invoice_origin ?? '').toLowerCase() === 'marketplace',
    [invoice?.invoice_origin],
  );
  const canonicalStatus = invoice ? toCanonicalInvoiceStatus(invoice.status) : 'Draft';
  const editable = canonicalStatus === 'Draft';

  const authToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  };

  useEffect(() => {
    if (!invoiceId) return;
    const load = async () => {
      setLoading(true);
      setError('');
      const token = await authToken();
      if (!token) { setError('Your session has expired.'); setLoading(false); return; }
      try {
        const response = await fetch(`/api/driver/finance/invoices/${invoiceId}`, { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json().catch(() => ({})) as { invoice?: InvoiceDraft; error?: string };
        if (!response.ok || !payload.invoice) {
          setError(payload.error ?? 'Invoice could not be loaded.');
          setLoading(false);
          return;
        }
        const row = payload.invoice;
        setInvoice(row);
        setClientName(row.client_name ?? '');
        setClientEmail(row.client_email ?? '');
        setClientAddress(row.client_address ?? '');
        setInvoiceDate(String(row.invoice_date ?? '').slice(0, 10));
        setDueDate(String(row.due_date ?? '').slice(0, 10));
        setPaymentTerms(row.payment_terms ?? '');
        setServiceDescription(row.service_description ?? 'Transport service');
        setNetAmount(String(Number(row.net_amount ?? 0).toFixed(2)));
        setVatRate(String(Number(row.vat_rate ?? 0)));
      } catch {
        setError('Network error loading invoice.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [invoiceId]);

  const saveDraft = async () => {
    if (!invoiceId || !editable) return false;
    setSaving(true);
    setError('');
    setNotice('');
    const token = await authToken();
    if (!token) { setError('Your session has expired.'); setSaving(false); return false; }
    try {
      const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/draft`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: clientName,
          client_email: clientEmail,
          client_address: clientAddress,
          invoice_date: invoiceDate,
          due_date: dueDate,
          payment_terms: paymentTerms,
          service_description: serviceDescription,
          net_amount: Number(netAmount),
          vat_rate: Number(vatRate),
        }),
      });
      const payload = await response.json().catch(() => ({})) as { invoice?: InvoiceDraft; error?: string };
      if (!response.ok || !payload.invoice) {
        setError(payload.error ?? 'Invoice draft could not be saved.');
        return false;
      }
      setInvoice(payload.invoice);
      setDueDate(String(payload.invoice.due_date ?? dueDate).slice(0, 10));
      setNotice('Draft saved. Nothing has been sent to the customer.');
      return true;
    } catch {
      setError('Network error saving invoice draft.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openPreview = async (saveFirst: boolean) => {
    if (saveFirst) {
      const saved = await saveDraft();
      if (!saved) return;
    }
    setPreviewing(true);
    setError('');
    const previewWindow = window.open('', '_blank');
    const token = await authToken();
    if (!token) {
      previewWindow?.close();
      setError('Your session has expired.');
      setPreviewing(false);
      return;
    }
    try {
      const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/preview`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        previewWindow?.close();
        setError(payload.error ?? 'Invoice preview could not be generated.');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      if (previewWindow) previewWindow.location.href = url;
      else window.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch {
      previewWindow?.close();
      setError('Network error generating invoice preview.');
    } finally {
      setPreviewing(false);
    }
  };

  if (loading || !invoiceId) return <ProtectedRoute allowedRoles={['driver','company_admin','owner']}><div className="hercules-original-surface"><PageContainer><p role="status">Loading invoice editor...</p></PageContainer></div></ProtectedRoute>;
  if (!invoice) return <ProtectedRoute allowedRoles={['driver','company_admin','owner']}><div className="hercules-original-surface"><PageContainer><Alert variant="destructive">{error||'Invoice not found.'}</Alert><Button variant="secondary" onClick={()=>router.back()}>Back</Button></PageContainer></div></ProtectedRoute>;

  const previewVat = marketplace ? Number(invoice.vat_amount) : Math.round(Number(netAmount || 0) * (Number(vatRate || 0) / 100) * 100) / 100;
  const previewTotal = marketplace ? Number(invoice.amount) : Math.round((Number(netAmount || 0) + previewVat) * 100) / 100;
  return (
    <ProtectedRoute allowedRoles={['driver','company_admin','owner']}>
      <div className="hercules-original-surface" data-hercules-driver-invoice-edit>
      <PageContainer>
        <PageHeader eyebrow="Business / Invoice draft" title={invoice.invoice_number} description={'Load '+invoice.job_ref+' · '+canonicalStatus}
          actions={<><Button variant="secondary" onClick={()=>router.push('/driver/finance/invoices/'+invoiceId)}>Cancel</Button><Button variant="secondary" disabled={previewing} onClick={()=>void openPreview(false)}>{previewing?'Opening...':'Preview current PDF'}</Button>{editable&&<Button disabled={saving} onClick={()=>void saveDraft()}>{saving?'Saving...':'Save Draft'}</Button>}{editable&&<Button variant="commercial" disabled={saving||previewing} onClick={()=>void openPreview(true)}>Save &amp; Preview</Button>}</>}/>
        {error&&<Alert variant="destructive">{error}</Alert>}{notice&&<Alert role="status">{notice}</Alert>}
        {!editable&&<Alert>This invoice is no longer Draft. It can be previewed, but sent invoices are locked against editing.</Alert>}
        {marketplace&&<Alert>Marketplace invoice: accepted price, VAT, currency and payment terms are locked to the commercial agreement. Editing cannot change the awarded quote.</Alert>}
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Invoice details" bodyClassName="grid gap-3 sm:grid-cols-2 p-4">
            <label className="flex flex-col gap-1 text-sm">Customer company<Input disabled={!editable} value={clientName} onChange={e=>setClientName(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm">Customer email<Input disabled={!editable} type="email" value={clientEmail} onChange={e=>setClientEmail(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">Billing address<Textarea rows={3} disabled={!editable} value={clientAddress} onChange={e=>setClientAddress(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm">Invoice date<Input disabled={!editable} type="date" value={invoiceDate} onChange={e=>setInvoiceDate(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm">Due date<Input disabled={!editable||marketplace} type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">Payment terms<Input disabled={!editable||marketplace} value={paymentTerms} onChange={e=>setPaymentTerms(e.target.value)}/></label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">Service description<Textarea rows={4} disabled={!editable} value={serviceDescription} onChange={e=>setServiceDescription(e.target.value)}/></label>
          </Panel>
          <Panel title="Commercial summary" bodyClassName="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">Net amount<Input disabled={!editable||marketplace} type="number" min="0.01" step="0.01" value={netAmount} onChange={e=>setNetAmount(e.target.value)}/></label>
              <label className="flex flex-col gap-1 text-sm">VAT<NativeSelect disabled={!editable||marketplace} value={vatRate} onChange={e=>setVatRate(e.target.value)}><NativeSelectOption value="0">0%</NativeSelectOption><NativeSelectOption value="5">5%</NativeSelectOption><NativeSelectOption value="20">20%</NativeSelectOption></NativeSelect></label>
            </div>
            <dl className="space-y-3 border-t pt-3"><div className="flex justify-between"><dt>Net</dt><dd>{money(marketplace?Number(invoice.net_amount):Number(netAmount||0),invoice.currency)}</dd></div><div className="flex justify-between"><dt>VAT</dt><dd>{money(previewVat,invoice.currency)}</dd></div><div className="flex justify-between border-t pt-3 font-semibold"><dt>PAYABLE</dt><dd>{money(previewTotal,invoice.currency)}</dd></div></dl>
            <p className="text-sm text-muted-foreground">Preview generates the real XDrive PDF in a new tab. It does not send email, store a sent document or change invoice status.</p>
          </Panel>
        </div>
      </PageContainer></div>
    </ProtectedRoute>
  );
}

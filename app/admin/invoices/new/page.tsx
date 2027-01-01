'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { useAuth } from '../../../components/AuthContext';
import { WORKFLOW_STAGES } from '../../workflowUi';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import {Button,buttonVariants} from '../../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import {Textarea} from '../../../components/workspace/hercules/original/components/ui/textarea';
import {FieldGroup} from '../../../components/workspace/hercules/original/components/ui/field';
import {Alert,AlertDescription} from '../../../components/workspace/hercules/original/components/ui/alert';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';
import { COMPANY_CONFIG } from '../../../config/company';
import { isSupabaseConfigured, supabase } from '../../../../lib/supabaseClient';
import { resolveActiveCompanyId } from '../../../../lib/activeCompany';
import type { Invoice } from '../../../../lib/types/database';
import { hasCompletePodEvidence } from '../../../../lib/jobs/podCompletion';

type JobPrefill = {
  id: string;
  company_id: string | null;
  assigned_company_id: string | null;
  awarded_carrier_company_id: string | null;
  customer_reference: string | null;
  client_name: string | null;
  client_email: string | null;
  pickup_location: string | null;
  pickup_datetime: string | null;
  delivery_location: string | null;
  delivery_datetime: string | null;
  load_details: string | null;
  special_requirements: string | null;
  budget_amount: number | null;
  currency: string | null;
  status: string | null;
  current_status: string | null;
  pod_generated: boolean | null;
  delivery_photos: string[] | null;
  pod_photos: string[] | null;
  delivery_signature_data: unknown;
  client_signature_name: string | null;
};

type CommercialAgreementPrefill = {
  buyer_company_id: string;
  supplier_company_id: string;
  agreed_amount: number | null;
  agreed_gross_amount: number | null;
  vat_rate: number | null;
  currency: string | null;
  payment_terms: string | null;
};

type BuyerCompanyPrefill = {
  name: string | null;
  email: string | null;
};

const firstNonEmpty = (...values: Array<string | null | undefined>) =>
  values.find((value) => typeof value === 'string' && value.trim().length > 0)?.trim() ?? '';

const parsePositiveNumber = (value: string | null) => {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
};

const parseVatRate = (value: string | null): 0 | 5 | 20 | null => {
  const parsed = value ? Number(value) : NaN;
  if (parsed === 0 || parsed === 5 || parsed === 20) return parsed;
  return null;
};

const normalizeVatRate = (value: number | null | undefined): 0 | 5 | 20 | null => {
  if (value === 0 || value === 5 || value === 20) return value;
  return null;
};

const normalizePaymentTerms = (value: string | null | undefined): Invoice['payment_terms'] | null => {
  const normalized = (value ?? '').trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === 'pay now' || normalized === 'immediate' || normalized === 'due on receipt') return 'Pay now';
  if (normalized.includes('30')) return '30 days';
  if (normalized.includes('14')) return '14 days';
  return null;
};

const computeDueDate = (invoiceDate: string, paymentTerms: Invoice['payment_terms']) => {
  if (paymentTerms === 'Pay now') return invoiceDate;
  const base = new Date(invoiceDate);
  base.setDate(base.getDate() + (paymentTerms === '14 days' ? 14 : 30));
  return base.toISOString().split('T')[0];
};

export default function NewInvoicePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, hasSupabaseSession } = useAuth();

  const [companyId, setCompanyId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [loadingJob, setLoadingJob] = useState(false);
  const [jobLoadError, setJobLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [jobPodReady, setJobPodReady] = useState<boolean | null>(null);

  const [jobId, setJobId] = useState(firstNonEmpty(searchParams.get('job_id'), searchParams.get('jobId')));
  const [jobRef, setJobRef] = useState(firstNonEmpty(searchParams.get('reference'), searchParams.get('jobRef'), searchParams.get('ref')));
  const [clientName, setClientName] = useState(
    firstNonEmpty(searchParams.get('client_name'), searchParams.get('clientName'), searchParams.get('customer_name'), searchParams.get('customerName'))
  );
  const [clientEmail, setClientEmail] = useState(
    firstNonEmpty(searchParams.get('client_email'), searchParams.get('clientEmail'), searchParams.get('customer_email'), searchParams.get('customerEmail'))
  );
  const [pickupLocation, setPickupLocation] = useState(firstNonEmpty(searchParams.get('pickupLocation'), searchParams.get('pickup_location')));
  const [pickupDateTime, setPickupDateTime] = useState(firstNonEmpty(searchParams.get('pickupDateTime'), searchParams.get('pickup_datetime')));
  const [deliveryLocation, setDeliveryLocation] = useState(firstNonEmpty(searchParams.get('deliveryLocation'), searchParams.get('delivery_location')));
  const [deliveryDateTime, setDeliveryDateTime] = useState(firstNonEmpty(searchParams.get('deliveryDateTime'), searchParams.get('delivery_datetime')));
  const [serviceDescription, setServiceDescription] = useState(firstNonEmpty(searchParams.get('serviceDescription'), searchParams.get('description')));
  const [currency, setCurrency] = useState(firstNonEmpty(searchParams.get('currency')) || 'GBP');
  const [amount, setAmount] = useState(parsePositiveNumber(firstNonEmpty(searchParams.get('amount'), searchParams.get('rate'), searchParams.get('price'))) ?? 0);
  const [vatRate, setVatRate] = useState<0 | 5 | 20>(parseVatRate(firstNonEmpty(searchParams.get('vat_rate'), searchParams.get('vatRate'))) ?? 20);
  const [paymentTerms, setPaymentTerms] = useState<Invoice['payment_terms']>('14 days');

  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return;
    let cancelled = false;

    const loadCompanyId = async () => {
      if (user.companyId) {
        setCompanyId(user.companyId);
        return;
      }
      const resolved = await resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: null });
      if (!cancelled) setCompanyId(resolved);
    };

    void loadCompanyId();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.companyId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !companyId) return;
    let cancelled = false;

    const generateInvoiceNo = async () => {
      const fallback = `${COMPANY_CONFIG.invoice.invoicePrefix}-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(Date.now()).slice(-3)}`;
      const { data } = await supabase.rpc('next_invoice_number', { p_company_id: companyId });
      if (!cancelled) {
        setInvoiceNumber(typeof data === 'string' && data.trim().length > 0 ? data : fallback);
      }
    };

    void generateInvoiceNo();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !companyId || !jobId || !hasSupabaseSession) return;
    let cancelled = false;

    const loadJobPrefill = async () => {
      setLoadingJob(true);
      setJobLoadError('');

      const { data, error } = await supabase
        .from('jobs')
        .select('id, company_id, assigned_company_id, awarded_carrier_company_id, customer_reference, client_name, client_email, pickup_location, pickup_datetime, delivery_location, delivery_datetime, load_details, special_requirements, budget_amount, currency, status, current_status, pod_generated, delivery_photos, pod_photos, delivery_signature_data, client_signature_name')
        .eq('id', jobId)
        .or(`company_id.eq.${companyId},assigned_company_id.eq.${companyId},awarded_carrier_company_id.eq.${companyId}`)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        setLoadingJob(false);
        setJobLoadError(error?.message ?? 'Unable to load job details for prefill.');
        return;
      }

      const job = data as JobPrefill;
      const jobStatus = String(job.current_status ?? job.status ?? '').trim().toLowerCase();
      const podReady =
        ['delivered', 'completed', 'invoiced'].includes(jobStatus) &&
        hasCompletePodEvidence(job);
      setJobPodReady(podReady);

      const fallbackJobRef = `JOB-${job.id.slice(0, 8).toUpperCase()}`;
      if (!jobRef) setJobRef(firstNonEmpty(job.customer_reference, fallbackJobRef));
      if (!clientName && job.client_name) setClientName(job.client_name);
      if (!clientEmail && job.client_email) setClientEmail(job.client_email);
      if (!pickupLocation && job.pickup_location) setPickupLocation(job.pickup_location);
      if (!pickupDateTime && job.pickup_datetime) setPickupDateTime(job.pickup_datetime);
      if (!deliveryLocation && job.delivery_location) setDeliveryLocation(job.delivery_location);
      if (!deliveryDateTime && job.delivery_datetime) setDeliveryDateTime(job.delivery_datetime);
      if (!serviceDescription) {
        const description = [job.load_details, job.special_requirements].filter(Boolean).join(' • ');
        if (description) setServiceDescription(description);
      }
      if (job.currency) setCurrency(job.currency);
      setJobId(job.id);

      const { data: agreementData, error: agreementError } = await supabase
        .from('job_commercial_agreements_effective')
        .select('buyer_company_id, supplier_company_id, agreed_amount, agreed_gross_amount, vat_rate, currency, payment_terms')
        .eq('job_id', job.id)
        .eq('supplier_company_id', companyId)
        .maybeSingle();

      if (cancelled) return;

      if (agreementError) {
        setLoadingJob(false);
        setJobLoadError(`Job loaded, but the accepted commercial agreement could not be read: ${agreementError.message}`);
        return;
      }

      if (agreementData) {
        const agreement = agreementData as CommercialAgreementPrefill;
        const agreementVatRate = normalizeVatRate(agreement.vat_rate);
        const agreedNet = typeof agreement.agreed_amount === 'number' && agreement.agreed_amount > 0
          ? agreement.agreed_amount
          : null;
        const agreedGross = typeof agreement.agreed_gross_amount === 'number' && agreement.agreed_gross_amount > 0
          ? agreement.agreed_gross_amount
          : agreedNet && agreementVatRate !== null
            ? Number((agreedNet * (1 + agreementVatRate / 100)).toFixed(2))
            : null;

        if (agreedGross) setAmount(agreedGross);
        if (agreementVatRate !== null) setVatRate(agreementVatRate);
        if (agreement.currency) setCurrency(agreement.currency);
        const canonicalTerms = normalizePaymentTerms(agreement.payment_terms);
        if (canonicalTerms) setPaymentTerms(canonicalTerms);

        if (agreement.buyer_company_id) {
          const { data: buyerData, error: buyerError } = await supabase
            .from('companies')
            .select('name, email')
            .eq('id', agreement.buyer_company_id)
            .maybeSingle();

          if (!cancelled && !buyerError && buyerData) {
            const buyer = buyerData as BuyerCompanyPrefill;
            if (buyer.name) setClientName(buyer.name);
            if (buyer.email) setClientEmail(buyer.email);
          }
        }
      } else if (!amount && typeof job.budget_amount === 'number' && job.budget_amount > 0) {
        setAmount(job.budget_amount);
      }

      setLoadingJob(false);
    };

    void loadJobPrefill();
    return () => {
      cancelled = true;
    };
  }, [companyId, hasSupabaseSession, jobId]); // eslint-disable-line react-hooks/exhaustive-deps

  const missingRequiredData = useMemo(() => {
    const missing: string[] = [];
    if (!companyId) missing.push('company profile');
    if (!invoiceNumber) missing.push('invoice number');
    if (!jobRef.trim()) missing.push('reference/job ref');
    if (!clientName.trim()) missing.push('client name');
    if (!(amount > 0)) missing.push('amount');
    if (jobId && jobPodReady !== true) missing.push('completed POD');
    return missing;
  }, [amount, clientName, companyId, invoiceNumber, jobId, jobPodReady, jobRef]);

  const invoiceDate = new Date().toISOString().split('T')[0];
  const dueDate = computeDueDate(invoiceDate, paymentTerms);
  const netAmount = amount > 0 ? Number((amount / (1 + vatRate / 100)).toFixed(2)) : 0;
  const vatAmount = amount > 0 ? Number((amount - netAmount).toFixed(2)) : 0;

  const handleCreateInvoice = async () => {
    setSaveError('');
    if (!isSupabaseConfigured || !companyId || !hasSupabaseSession) {
      setSaveError('A live Supabase session and company context are required to create invoices safely.');
      return;
    }
    if (missingRequiredData.length > 0) {
      setSaveError(`Missing required data: ${missingRequiredData.join(', ')}.`);
      return;
    }

    try {
      setSaving(true);
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (sessionError || !accessToken) {
        setSaveError('Your session expired. Please sign in again.');
        return;
      }

      const response = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          companyId,
          invoiceNumber,
          jobRef: jobRef.trim(),
          jobId: jobId || null,
          invoiceDate,
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim() || null,
          pickupLocation: pickupLocation.trim() || null,
          pickupDateTime: pickupDateTime.trim() || null,
          deliveryLocation: deliveryLocation.trim() || null,
          deliveryDateTime: deliveryDateTime.trim() || null,
          serviceDescription: serviceDescription.trim() || null,
          amount,
          vatRate,
          currency: currency || 'GBP',
          paymentTerms,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        invoice?: { id?: string };
      };
      if (!response.ok || !payload.invoice?.id) {
        setSaveError(payload.error || 'Failed to create invoice.');
        return;
      }
      router.push(`/admin/invoices/${payload.invoice.id}`);
    } finally {
      setSaving(false);
    }
  };

  return <ProtectedRoute><div className="hercules-original-surface" data-hercules-invoice-create><PageContainer>
    <PageHeader eyebrow="Business" title="Create New Invoice" description="Create an invoice from authorised job, POD and commercial details." actions={<>
      <Link href="/admin/invoices" className={buttonVariants({variant:'secondary'})}>Invoices</Link>
      <Link href="/admin/jobs" className={buttonVariants({variant:'secondary'})}>Jobs</Link>
      {jobId&&<Link href={'/admin/jobs/'+encodeURIComponent(jobId.trim())} className={buttonVariants({variant:'secondary'})}>Job Detail</Link>}
    </>}/>
    <nav className="flex flex-wrap gap-1" aria-label="Booking workflow">{WORKFLOW_STAGES.map(stage=><Link key={stage.id} href={stage.href} aria-current={stage.id==='invoice'?'page':undefined} className={buttonVariants({variant:stage.id==='invoice'?'default':'secondary',size:'sm'})}>{stage.label}</Link>)}</nav>
    {(jobLoadError||saveError)&&<Alert variant="destructive"><AlertDescription>{jobLoadError||saveError}</AlertDescription></Alert>}
    <Panel title="Creation Context" bodyClassName="space-y-3 p-4 text-sm">
      <p>{loadingJob?'Loading job, POD and accepted commercial agreement...':'Query params and job context have been applied to this draft.'}</p>
      {jobId&&<Alert variant={jobPodReady===true?'default':'destructive'}><AlertDescription>{jobPodReady===true?'POD complete — invoice creation is unlocked.':'POD required — complete delivery photo evidence, recipient signature and recipient name before creating the invoice.'}</AlertDescription></Alert>}
      <Alert variant={missingRequiredData.length?'destructive':'default'}><AlertDescription>{missingRequiredData.length?'Missing required data: '+missingRequiredData.join(', ')+'. Complete the requirements below before saving.':'All required data is present. You can create the invoice now.'}</AlertDescription></Alert>
    </Panel>
    <Panel title="Invoice details" bodyClassName="p-4">
      <FieldGroup className="gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="grid gap-2 text-sm font-medium">Invoice Number<Input value={invoiceNumber} onChange={e=>setInvoiceNumber(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Reference / Job Ref<Input value={jobRef} onChange={e=>setJobRef(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Job ID<Input value={jobId} onChange={e=>setJobId(e.target.value)} placeholder="optional"/></label>
          <label className="grid gap-2 text-sm font-medium">Client Name<Input value={clientName} onChange={e=>setClientName(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Client Email<Input value={clientEmail} onChange={e=>setClientEmail(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Amount<Input type="number" min="0" step="0.01" value={amount||''} onChange={e=>setAmount(Math.max(0,Number(e.target.value)||0))}/></label>
          <label className="grid gap-2 text-sm font-medium">VAT Rate<NativeSelect className="w-full" value={vatRate} onChange={e=>setVatRate(Number(e.target.value) as 0|5|20)}><option value={0}>0%</option><option value={5}>5%</option><option value={20}>20%</option></NativeSelect></label>
          <label className="grid gap-2 text-sm font-medium">Payment Terms<NativeSelect className="w-full" value={paymentTerms} onChange={e=>setPaymentTerms(e.target.value as Invoice['payment_terms'])}><option value="Pay now">Pay now</option><option value="14 days">14 days</option><option value="30 days">30 days</option></NativeSelect></label>
          <label className="grid gap-2 text-sm font-medium">Currency<Input value={currency} onChange={e=>setCurrency(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Pickup Location<Input value={pickupLocation} onChange={e=>setPickupLocation(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Pickup Date/Time<Input value={pickupDateTime} onChange={e=>setPickupDateTime(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Delivery Location<Input value={deliveryLocation} onChange={e=>setDeliveryLocation(e.target.value)}/></label>
          <label className="grid gap-2 text-sm font-medium">Delivery Date/Time<Input value={deliveryDateTime} onChange={e=>setDeliveryDateTime(e.target.value)}/></label>
        </div>
        <label className="grid gap-2 text-sm font-medium">Service Description<Textarea value={serviceDescription} onChange={e=>setServiceDescription(e.target.value)} rows={3}/></label>
        <div className="rounded-md border bg-muted/30 p-3 text-sm">Invoice date: <strong>{invoiceDate}</strong> · Due date: <strong>{dueDate}</strong> · Net: <strong>£{netAmount.toFixed(2)}</strong> · VAT: <strong>£{vatAmount.toFixed(2)}</strong> · Total: <strong>£{amount.toFixed(2)}</strong></div>
        <div className="flex flex-wrap justify-end gap-2">
          <Link href="/admin/invoices" className={buttonVariants({variant:'secondary'})}>Cancel</Link>
          <Button variant="commercial" onClick={()=>void handleCreateInvoice()} disabled={saving||loadingJob||(Boolean(jobId)&&jobPodReady!==true)}>{saving?'Creating...':'Create Invoice'}</Button>
        </div>
      </FieldGroup>
    </Panel>
  </PageContainer></div></ProtectedRoute>;
}
'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../../components/ProtectedRoute';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import {Button} from '../../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import {Textarea} from '../../../components/workspace/hercules/original/components/ui/textarea';
import {FieldGroup} from '../../../components/workspace/hercules/original/components/ui/field';
import {Alert,AlertDescription} from '../../../components/workspace/hercules/original/components/ui/alert';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';
import InvoiceTemplate, { InvoiceData } from '../../../components/InvoiceTemplate';
import { COMPANY_CONFIG } from '../../../config/company';
import { supabase, isSupabaseConfigured } from '../../../../lib/supabaseClient';
import { useAuth } from '../../../components/AuthContext';
import {
  DEFAULT_COMPANY_SETTINGS,
  hasConfiguredBankDetails,
  loadCompanySettings,
  type CompanySettingsValues,
} from '../../../../lib/companySettings';
import { downloadInvoicePdf } from '../../../../lib/invoicePdf';
import { resolveActiveCompanyId } from '../../../../lib/activeCompany';
import type { Invoice } from '../../../../lib/types/database';
import {
  CANONICAL_INVOICE_STATUSES,
  toCanonicalInvoiceStatusWithDueDate,
  type CanonicalInvoiceStatus,
} from '../../../../lib/invoiceStatus';

type InvoiceStatusHistoryItem = {
  id: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  changed_at: string;
};

type InvoicePaymentHistoryItem = {
  id: string;
  amount: number;
  currency: string;
  paid_at: string;
  settlement_method: string;
  external_reference: string | null;
  note: string | null;
};

/** Map Supabase Invoice row → InvoiceData used by the UI */
function dbToInvoiceData(row: Invoice): InvoiceData {
  const status = toCanonicalInvoiceStatusWithDueDate(row.status, row.due_date);
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    jobRef: row.job_ref,
    date: row.invoice_date,
    dueDate: row.due_date,
    status,
    clientName: row.client_name,
    clientAddress: row.client_address ?? '',
    clientEmail: row.client_email ?? '',
    pickupLocation: row.pickup_location ?? '',
    pickupDateTime: row.pickup_datetime ?? '',
    deliveryLocation: row.delivery_location ?? '',
    deliveryDateTime: row.delivery_datetime ?? '',
    deliveryRecipient: row.delivery_recipient ?? '',
    serviceDescription: row.service_description ?? '',
    amount: Number(row.amount),
    netAmount: Number(row.net_amount),
    vatAmount: Number(row.vat_amount),
    vatRate: row.vat_rate as 0 | 5 | 20,
    paymentTerms: (row.payment_terms as 'Pay now' | '14 days' | '30 days') ?? '14 days',
    lateFee: COMPANY_CONFIG.payment.lateFeeNote,
    podPhotos: row.pod_photos ?? undefined,
    signature: row.signature ?? undefined,
    recipientName: row.recipient_name ?? undefined,
    loadId: row.load_id ?? undefined,
    customerRef: row.customer_ref ?? undefined,
    vehicleType: row.vehicle_type ?? undefined,
    vehicleRegistration: row.vehicle_registration ?? undefined,
    orderedAt: row.ordered_at ?? undefined,
    deliveredAt: row.delivered_at ?? undefined,
    leftAt: row.left_at ?? undefined,
    noOfItems: row.no_of_items ?? undefined,
    deliveryNotes: row.delivery_notes ?? undefined,
    cargoSummary: row.cargo_summary ?? undefined,
    issuerName: row.issuer_name_snapshot ?? undefined,
    issuerAddress: row.issuer_address_snapshot ?? undefined,
    issuerCompanyNumber: row.issuer_company_number_snapshot ?? undefined,
    issuerVatNumber: row.issuer_vat_number_snapshot ?? undefined,
    issuerXdId: row.issuer_xd_id_snapshot ?? undefined,
    issuerEmail: row.issuer_email_snapshot ?? undefined,
    issuerPhone: row.issuer_phone_snapshot ?? undefined,
    customerCompanyNumber: row.customer_company_number_snapshot ?? undefined,
    customerVatNumber: row.customer_vat_number_snapshot ?? undefined,
    customerXdId: row.customer_xd_id_snapshot ?? undefined,
    bankAccountName: row.bank_account_name_snapshot ?? undefined,
    bankSortCode: row.bank_sort_code_snapshot ?? undefined,
    bankAccountNumber: row.bank_account_number_snapshot ?? undefined,
    documentType: row.document_type ?? 'invoice',
    adjustmentReason: row.adjustment_reason ?? undefined,
  };
}

export default function InvoiceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const invoiceId = params?.id as string;
  const isNew = invoiceId === 'new';
  const { user, hasSupabaseSession } = useAuth();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companySettings, setCompanySettings] = useState<CompanySettingsValues>(DEFAULT_COMPANY_SETTINGS);

  // Read optional job pre-fill values from URL search params (no localStorage)
  const prefillJobRef = searchParams?.get('jobRef') ?? '';
  const prefillClientName = searchParams?.get('clientName') ?? '';
  const prefillClientEmail = searchParams?.get('clientEmail') ?? '';
  const prefillPickupLocation = searchParams?.get('pickupLocation') ?? '';
  const prefillPickupDateTime = searchParams?.get('pickupDateTime') ?? '';
  const prefillDeliveryLocation = searchParams?.get('deliveryLocation') ?? '';
  const prefillDeliveryDateTime = searchParams?.get('deliveryDateTime') ?? '';
  const prefillServiceDescription = searchParams?.get('serviceDescription') ?? '';
  const prefillJobId = searchParams?.get('jobId');

  const [formData, setFormData] = useState<InvoiceData>({
    id: '',
    invoiceNumber: '',
    jobRef: prefillJobRef,
    date: new Date().toISOString().split('T')[0],
    dueDate: '',
    status: 'Draft',
    clientName: prefillClientName,
    clientAddress: '',
    clientEmail: prefillClientEmail,
    pickupLocation: prefillPickupLocation,
    pickupDateTime: prefillPickupDateTime,
    deliveryLocation: prefillDeliveryLocation,
    deliveryDateTime: prefillDeliveryDateTime,
    deliveryRecipient: '',
    serviceDescription: prefillServiceDescription,
    amount: 0,
    paymentTerms: '14 days',
    lateFee: COMPANY_CONFIG.payment.lateFeeNote,
    vatRate: COMPANY_CONFIG.vat.defaultRate as 0 | 5 | 20,
    netAmount: 0,
    vatAmount: 0,
  });

  const [showPreview, setShowPreview] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [statusHistory, setStatusHistory] = useState<InvoiceStatusHistoryItem[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<InvoicePaymentHistoryItem[]>([]);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState<'void' | null>(null);
  const [adjustmentType, setAdjustmentType] = useState<'supplementary' | 'credit_note'>('supplementary');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [adjustmentWorking, setAdjustmentWorking] = useState(false);
  const [showAdjustmentForm, setShowAdjustmentForm] = useState(false);
  const [parentInvoiceNumber, setParentInvoiceNumber] = useState('');
  const [linkedJobId, setLinkedJobId] = useState<string | null>(prefillJobId);
  const [paymentInput, setPaymentInput] = useState({
    amount: '',
    method: 'bank_transfer',
    paidAt: new Date().toISOString().slice(0, 16),
    reference: '',
    note: '',
  });

  // Load the company ID for the current user (needed to write invoices to Supabase)
  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return;
    let cancelled = false;
    const fetchCompanyId = async () => {
      if (user.companyId) {
        setCompanyId(user.companyId);
        return;
      }
      const resolvedCompanyId = await resolveActiveCompanyId({
        userId: user.id,
        fallbackCompanyId: null,
      });
      if (cancelled) return;
      if (resolvedCompanyId) {
        setCompanyId(resolvedCompanyId);
        return;
      }
    };
    void fetchCompanyId();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.companyId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !companyId) return;
    let cancelled = false;

    const fetchSettings = async () => {
      const settings = await loadCompanySettings(supabase, companyId);
      if (!cancelled) {
        setCompanySettings(settings);
      }
    };

    fetchSettings();

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  // Load existing invoice once when invoiceId changes
  useEffect(() => {
    if (!isNew) {
      loadInvoice();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId, companyId, hasSupabaseSession]);

  // Generate new invoice data once on mount for new invoices;
  // re-run if companyId resolves so we can use the DB sequence number
  useEffect(() => {
    if (isNew) {
      generateNewInvoiceData();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, companyId, companySettings.jobRefPrefix, companySettings.invoicePrefix]);

  useEffect(() => {
    if (!isNew) return;
    setFormData((prev) => ({
      ...prev,
      paymentTerms: companySettings.paymentTerms,
      lateFee: COMPANY_CONFIG.payment.lateFeeNote,
      vatRate: companySettings.defaultVatRate as 0 | 5 | 20,
    }));
  }, [companySettings, isNew]);

  useEffect(() => {
    if (formData.date && formData.paymentTerms) {
      const invoiceDate = new Date(formData.date);
      const daysToAdd = formData.paymentTerms === '14 days' ? 14 : 30;
      const dueDate = new Date(invoiceDate);
      dueDate.setDate(dueDate.getDate() + daysToAdd);
      setFormData((prev) => ({
        ...prev,
        dueDate: dueDate.toISOString().split('T')[0],
      }));
    }
  }, [formData.date, formData.paymentTerms]);

  // Calculate VAT breakdown whenever amount or VAT rate changes
  useEffect(() => {
    if (formData.amount > 0) {
      const netAmount = formData.amount / (1 + formData.vatRate / 100);
      const vatAmount = formData.amount - netAmount;
      setFormData((prev) => ({
        ...prev,
        netAmount: Number(netAmount.toFixed(2)),
        vatAmount: Number(vatAmount.toFixed(2)),
      }));
    }
  }, [formData.amount, formData.vatRate]);

  // Generate unique Job Reference using timestamp to prevent collisions
  // Format: DC-YYMMDD-XXXX where XXXX is based on timestamp
  // NOTE: In production, use a proper sequential counter from database
  const generateJobRef = () => {
    const now = new Date();
    const yy = now.getFullYear().toString().slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    // Use last 4 digits of timestamp + random component for better uniqueness
    const timePart = String(now.getTime()).slice(-3);
    const randomPart = String(Math.floor(Math.random() * 10));
    const xxxx = (timePart + randomPart).padStart(4, '0');
    return `${companySettings.jobRefPrefix}-${yy}${mm}${dd}-${xxxx}`;
  };

  // Generate unique Invoice Number using timestamp
  // Format: INV-YYYYMM-XXX
  // NOTE: In production, use a proper sequential counter from database
  const generateInvoiceNumber = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    // Use last 3 digits of timestamp for better distribution
    const uniqueId = String(now.getTime()).slice(-3);
    return `${companySettings.invoicePrefix}-${year}${month}-${uniqueId}`;
  };

  const generateNewInvoiceData = async () => {
    const tempId = crypto.randomUUID ? crypto.randomUUID() : `invoice_${Date.now()}`;
    let invoiceNumber = generateInvoiceNumber();

    // Use the DB sequence helper when Supabase is available
    if (isSupabaseConfigured && companyId) {
      const { data } = await supabase.rpc('next_invoice_number', { p_company_id: companyId });
      if (data) invoiceNumber = data as string;
      // DB will assign the UUID on insert; keep the locally generated one for the form
    }

    const jobRef = generateJobRef();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);

    setFormData((prev) => ({
      ...prev,
      id: tempId,
      jobRef,
      invoiceNumber,
      dueDate: dueDate.toISOString().split('T')[0],
    }));
  };

  const loadInvoiceLedger = async (targetInvoiceId: string, targetCompanyId: string) => {
    if (!isSupabaseConfigured || !hasSupabaseSession || !targetInvoiceId || !targetCompanyId) return;

    const [{ data: statusRows }, { data: paymentRows }] = await Promise.all([
      supabase
        .from('invoice_status_history')
        .select('id, from_status, to_status, note, changed_at')
        .eq('invoice_id', targetInvoiceId)
        .eq('company_id', targetCompanyId)
        .order('changed_at', { ascending: false }),
      supabase
        .from('invoice_payment_history')
        .select('id, amount, currency, paid_at, settlement_method, external_reference, note')
        .eq('invoice_id', targetInvoiceId)
        .eq('company_id', targetCompanyId)
        .order('paid_at', { ascending: false }),
    ]);

    setStatusHistory((statusRows ?? []) as InvoiceStatusHistoryItem[]);
    setPaymentHistory((paymentRows ?? []) as InvoicePaymentHistoryItem[]);
  };

  const loadInvoice = async () => {
    // Try Supabase first
    if (isSupabaseConfigured && hasSupabaseSession) {
      if (!companyId) {
        setSaveMessage('Company profile not loaded. Invoice data is unavailable.');
        return;
      }
      const { data, error } = await supabase
        .from('invoices')
        .select('id, company_id, created_by, invoice_number, job_ref, job_id, invoice_date, due_date, status, payment_status, client_name, client_address, client_email, pickup_location, pickup_datetime, delivery_location, delivery_datetime, delivery_recipient, service_description, amount, net_amount, vat_amount, vat_rate, currency, payment_terms, late_fee, pod_photos, signature, recipient_name, load_id, customer_ref, vehicle_type, vehicle_registration, ordered_at, delivered_at, left_at, no_of_items, delivery_notes, cargo_summary, issuer_name_snapshot, issuer_address_snapshot, issuer_company_number_snapshot, issuer_vat_number_snapshot, issuer_xd_id_snapshot, issuer_email_snapshot, issuer_phone_snapshot, customer_company_number_snapshot, customer_vat_number_snapshot, customer_xd_id_snapshot, bank_account_name_snapshot, bank_sort_code_snapshot, bank_account_number_snapshot, document_type, parent_invoice_id, adjustment_reason, created_at, updated_at')
        .eq('id', invoiceId)
        .eq('company_id', companyId)
        .single();
      if (!error && data) {
        const mapped = dbToInvoiceData(data as unknown as Invoice);
        let parentNumber = '';
        if (typeof data.parent_invoice_id === 'string' && data.parent_invoice_id) {
          const { data: parentInvoice } = await supabase
            .from('invoices')
            .select('invoice_number')
            .eq('id', data.parent_invoice_id)
            .eq('company_id', companyId)
            .maybeSingle();
          parentNumber = String(parentInvoice?.invoice_number ?? '');
        }
        setParentInvoiceNumber(parentNumber);
        setFormData({ ...mapped, parentInvoiceNumber: parentNumber || undefined });
        setLinkedJobId(typeof data.job_id === 'string' ? data.job_id : null);
        await loadInvoiceLedger(invoiceId, companyId);
        return;
      }
      if (error && error.code !== 'PGRST116') {
        console.error('Failed to load invoice from Supabase:', error.message);
      }
      setSaveMessage('Invoice not found');
      return;
    }
    setSaveMessage('A live Supabase session is required to access invoice data safely.');
  };

  const handleSave = async () => {
    if (!isSupabaseConfigured || !companyId) {
      setSaveMessage('A live Supabase session and company profile are required to save invoices safely.');
      setTimeout(() => setSaveMessage(''), 4000);
      return;
    }
    if (!isNew && formData.status !== 'Draft') {
      setSaveMessage('Only draft invoices can be edited.');
      setTimeout(() => setSaveMessage(''), 4000);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ?? null;
    if (!token) {
      setSaveMessage('A live Supabase session is required to save invoices safely.');
      return;
    }

    const response = await fetch(isNew ? '/api/admin/invoices' : `/api/admin/invoices/${encodeURIComponent(invoiceId)}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId, invoiceNumber: formData.invoiceNumber, jobRef: formData.jobRef,
        jobId: linkedJobId, invoiceDate: formData.date, clientName: formData.clientName,
        clientAddress: formData.clientAddress || null, clientEmail: formData.clientEmail || null,
        pickupLocation: formData.pickupLocation || null, pickupDateTime: formData.pickupDateTime || null,
        deliveryLocation: formData.deliveryLocation || null, deliveryDateTime: formData.deliveryDateTime || null,
        deliveryRecipient: formData.deliveryRecipient || null,
        serviceDescription: formData.serviceDescription || null,
        amount: formData.amount, vatRate: formData.vatRate, currency: 'GBP', paymentTerms: formData.paymentTerms,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { invoice?: { id?: string }; error?: string };
    if (!response.ok) {
      setSaveMessage(`Error saving invoice: ${payload.error ?? 'Invoice could not be saved.'}`);
      setTimeout(() => setSaveMessage(''), 4000);
      return;
    }
    setSaveMessage('Invoice saved successfully!');
    if (isNew && payload.invoice?.id) router.push(`/admin/invoices/${payload.invoice.id}`);
    else await loadInvoice();
    setTimeout(() => setSaveMessage(''), 3000);
  };

  const handleRecordPayment = async () => {
    if (isNew || !companyId || !invoiceId) {
      setSaveMessage('Save the invoice first before recording payments.');
      return;
    }

    const amount = Number(paymentInput.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setSaveMessage('Enter a valid payment amount.');
      return;
    }

    setRecordingPayment(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setSaveMessage('A live Supabase session is required to record payments safely.');
      setRecordingPayment(false);
      return;
    }

    const response = await fetch(`/api/admin/invoices/${invoiceId}/payment-history`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency: 'GBP',
        paid_at: new Date(paymentInput.paidAt).toISOString(),
        settlement_method: paymentInput.method,
        external_reference: paymentInput.reference.trim() || null,
        note: paymentInput.note.trim() || null,
        idempotency_key: crypto.randomUUID(),
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({ error: 'Failed to record payment.' })) as { error?: string };
      setSaveMessage(`Error recording payment: ${payload.error ?? 'Failed to record payment.'}`);
      setRecordingPayment(false);
      return;
    }

    await loadInvoice();
    setPaymentInput({
      amount: '',
      method: 'bank_transfer',
      paidAt: new Date().toISOString().slice(0, 16),
      reference: '',
      note: '',
    });
    setSaveMessage('Payment recorded successfully.');
    setRecordingPayment(false);
  };

  const handleMarkAsPaid = async () => {
    if (isNew || !companyId || !invoiceId || outstandingBalance <= 0 || markingPaid) return;
    setMarkingPaid(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setSaveMessage('A live Supabase session is required to record payments safely.');
      setMarkingPaid(false);
      return;
    }

    const response = await fetch(`/api/admin/invoices/${invoiceId}/payment-history`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Number(outstandingBalance.toFixed(2)),
        currency: 'GBP',
        paid_at: new Date().toISOString(),
        settlement_method: paymentInput.method,
        external_reference: paymentInput.reference.trim() || null,
        note: paymentInput.note.trim() || 'Recorded as full settlement from admin invoice detail.',
        idempotency_key: crypto.randomUUID(),
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({ error: 'Failed to settle invoice.' })) as { error?: string };
      setSaveMessage(`Error settling invoice: ${payload.error ?? 'Failed to settle invoice.'}`);
      setMarkingPaid(false);
      return;
    }

    await loadInvoice();
    setSaveMessage('Invoice settled successfully.');
    setMarkingPaid(false);
  };

  const handleSendInvoiceEmail = async () => {
    if (isNew || !invoiceId || sendingInvoice) return;
    setSendingInvoice(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setSaveMessage('A live Supabase session is required to send invoices safely.');
      setSendingInvoice(false);
      return;
    }

    const response = await fetch(`/api/driver/finance/invoices/${invoiceId}/submit`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
      },
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({ error: 'Failed to send invoice.' })) as { error?: string };
      setSaveMessage(`Error sending invoice: ${payload.error ?? 'Failed to send invoice.'}`);
      setSendingInvoice(false);
      return;
    }

    await loadInvoice();
    setSaveMessage('Invoice sent by email successfully.');
    setSendingInvoice(false);
  };

  const handleInvoiceLifecycle = async (action: 'void') => {
    if (isNew || !invoiceId || lifecycleAction) return;
    setLifecycleAction(action);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setSaveMessage('A live Supabase session is required to update invoice lifecycle safely.');
      setLifecycleAction(null);
      return;
    }

    const response = await fetch(`/api/admin/invoices/${invoiceId}/lifecycle`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action,
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({ error: 'Failed to update invoice lifecycle.' })) as { error?: string };
      setSaveMessage(`Error updating lifecycle: ${payload.error ?? 'Failed to update invoice lifecycle.'}`);
      setLifecycleAction(null);
      return;
    }

    await loadInvoice();
    setSaveMessage('Invoice voided successfully.');
    setLifecycleAction(null);
  };

  const handleCreateAdjustment = async () => {
    if (isNew || !invoiceId || adjustmentWorking) return;
    const amount = Number(adjustmentAmount);
    const reason = adjustmentReason.trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      setSaveMessage('Enter a valid adjustment amount greater than zero.');
      return;
    }
    if (reason.length < 5) {
      setSaveMessage('Enter a clear adjustment reason of at least 5 characters.');
      return;
    }

    setAdjustmentWorking(true);
    setSaveMessage('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setSaveMessage('A live Supabase session is required to create invoice adjustments safely.');
      setAdjustmentWorking(false);
      return;
    }

    const response = await fetch(`/api/admin/invoices/${invoiceId}/adjustments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        documentType: adjustmentType,
        amount,
        reason,
      }),
    });

    const payload = await response.json().catch(() => ({})) as { error?: string; invoice?: { id?: string; invoice_number?: string } };
    if (!response.ok || !payload.invoice?.id) {
      setSaveMessage(`Error creating adjustment: ${payload.error ?? 'Invoice adjustment could not be created.'}`);
      setAdjustmentWorking(false);
      return;
    }

    setShowAdjustmentForm(false);
    setAdjustmentAmount('');
    setAdjustmentReason('');
    setAdjustmentWorking(false);
    router.push(`/admin/invoices/${payload.invoice.id}`);
  };

  const handleWhatsAppShare = () => {
    const paymentLines = [];

    if (hasConfiguredBankDetails(companySettings)) {
      paymentLines.push(
        `Bank Transfer: Sort Code ${companySettings.bankSortCode}, Account ${companySettings.bankAccountNumber}`
      );
    }

    if (companySettings.paypalEmail) {
      paymentLines.push(`PayPal: ${companySettings.paypalEmail}`);
    }

    if (paymentLines.length === 0) {
      paymentLines.push('Payment details available on request.');
    }

    const message = encodeURIComponent(
      `Invoice ${formData.invoiceNumber}\n` +
      `Job Ref: ${formData.jobRef}\n` +
      `Amount: £${formData.amount.toFixed(2)}\n` +
      `Due Date: ${new Date(formData.dueDate).toLocaleDateString('en-GB')}\n\n` +
      `Please make payment via:\n` +
      paymentLines.join('\n')
    );
    window.open(`https://wa.me/?text=${message}`, '_blank');
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      await downloadInvoicePdf({ invoice: formData, companySettings });
      setSaveMessage('Invoice PDF downloaded.');
    } catch (error) {
      console.error('Failed to download invoice PDF:', error);
      setSaveMessage('Error downloading invoice PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const totalPaid = paymentHistory.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const outstandingBalance = formData.documentType === 'credit_note' ? 0 : Math.max(0, Number(formData.amount || 0) - totalPaid);
  return <ProtectedRoute><div className="hercules-original-surface" data-hercules-invoice-detail><PageContainer>
    <PageHeader eyebrow="Business" title={isNew?'Create New Invoice':'Edit Invoice'} description={isNew?'Fill in the details below':'Invoice '+formData.invoiceNumber} actions={<Button variant="secondary" onClick={()=>router.push('/admin/invoices')}>Back to Invoices</Button>}/>
    <div className={showPreview?'grid min-w-0 gap-4 xl:grid-cols-2':'min-w-0'}>
      <div className="min-w-0 space-y-4">
        <Panel title="Invoice actions" bodyClassName="space-y-4 p-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="positive" onClick={handleSave}>Save Invoice</Button>
            <Button variant="secondary" onClick={()=>setShowPreview(!showPreview)}>{showPreview?'Hide':'Show'} Preview</Button>
            <Button variant="secondary" onClick={()=>void handleDownloadPdf()} disabled={downloadingPdf}>{downloadingPdf?'Preparing PDF...':'Download PDF'}</Button>
            {!isNew&&outstandingBalance>0&&<Button variant="positive" disabled={markingPaid} onClick={()=>void handleMarkAsPaid()}>{markingPaid?'Updating...':'Settle Outstanding Balance'}</Button>}
            {!isNew&&formData.status==='Draft'&&<Button disabled={sendingInvoice} onClick={()=>void handleSendInvoiceEmail()}>{sendingInvoice?'Sending...':'Send Invoice'}</Button>}
            {!isNew&&formData.status!=='Paid'&&formData.status!=='Cancelled'&&<Button variant="danger" disabled={lifecycleAction!==null} onClick={()=>void handleInvoiceLifecycle('void')}>{lifecycleAction==='void'?'Voiding...':'Void Invoice'}</Button>}
            {!isNew&&!['Draft','Cancelled'].includes(formData.status)&&formData.documentType!=='credit_note'&&<Button variant="secondary" disabled={adjustmentWorking} onClick={()=>{setShowAdjustmentForm(value=>!value);setAdjustmentType(formData.documentType==='supplementary'?'credit_note':'supplementary')}}>{showAdjustmentForm?'Close Adjustment':'Supplementary / Credit Note'}</Button>}
            <Button variant="secondary" onClick={handleWhatsAppShare}>WhatsApp</Button>
          </div>
          {showAdjustmentForm&&!isNew&&formData.documentType!=='credit_note'&&<Panel title="Create invoice adjustment" bodyClassName="space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium">Document type<NativeSelect className="w-full" value={adjustmentType} onChange={event=>setAdjustmentType(event.target.value as 'supplementary'|'credit_note')}>{formData.documentType==='invoice'?<option value="supplementary">Supplementary invoice</option>:null}<option value="credit_note">Credit note</option></NativeSelect></label>
              <label className="grid gap-2 text-sm font-medium">Gross amount (£)<Input type="number" min="0.01" step="0.01" value={adjustmentAmount} onChange={event=>setAdjustmentAmount(event.target.value)} placeholder="0.00"/></label>
            </div>
            <label className="grid gap-2 text-sm font-medium">Reason<Textarea maxLength={1000} value={adjustmentReason} onChange={event=>setAdjustmentReason(event.target.value)} placeholder="Explain the additional charge or credit clearly."/></label>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">This creates a separate {adjustmentType==='credit_note'?'credit note':'supplementary invoice'} linked to {parentInvoiceNumber||formData.invoiceNumber}.</span><Button variant="commercial" disabled={adjustmentWorking||!adjustmentAmount||adjustmentReason.trim().length<5} onClick={()=>void handleCreateAdjustment()}>{adjustmentWorking?'Creating...':'Create '+(adjustmentType==='credit_note'?'Credit Note':'Supplementary Invoice')}</Button></div>
          </Panel>}
          {saveMessage&&<Alert variant={saveMessage.includes('Error')?'destructive':'default'}><AlertDescription>{saveMessage}</AlertDescription></Alert>}
        </Panel>
        {!isNew&&<Panel title="Finance Tracking (recording only)" bodyClassName="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-2 text-sm font-medium">Amount (£)<Input type="number" step="0.01" placeholder="Amount (£)" value={paymentInput.amount} onChange={e=>setPaymentInput(prev=>({...prev,amount:e.target.value}))}/></label>
            <label className="grid gap-2 text-sm font-medium">Paid at<Input type="datetime-local" value={paymentInput.paidAt} onChange={e=>setPaymentInput(prev=>({...prev,paidAt:e.target.value}))}/></label>
            <label className="grid gap-2 text-sm font-medium">Method<NativeSelect className="w-full" value={paymentInput.method} onChange={e=>setPaymentInput(prev=>({...prev,method:e.target.value}))}><option value="bank_transfer">Bank transfer</option><option value="other">Other / external reference</option><option value="cash">Cash</option><option value="other">Other</option></NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">Reference<Input type="text" placeholder="Reference" value={paymentInput.reference} onChange={e=>setPaymentInput(prev=>({...prev,reference:e.target.value}))}/></label>
          </div>
          <label className="grid gap-2 text-sm font-medium">Payment note (optional)<Textarea placeholder="Payment note (optional)" value={paymentInput.note} onChange={e=>setPaymentInput(prev=>({...prev,note:e.target.value}))} rows={2}/></label>
          <Button variant="positive" disabled={recordingPayment} onClick={()=>void handleRecordPayment()}>{recordingPayment?'Recording...':'Record Payment'}</Button>
          <div className="grid gap-3 sm:grid-cols-2">
            <Panel title="Status timeline" bodyClassName="max-h-52 overflow-y-auto space-y-2 p-3 text-sm">{statusHistory.length===0?<p className="text-muted-foreground">No status history yet.</p>:statusHistory.map(item=><div key={item.id} className="border-b pb-2 last:border-0"><span>{item.from_status??'—'} → </span><StatusBadge tone="neutral">{item.to_status}</StatusBadge><p className="text-xs text-muted-foreground">{new Date(item.changed_at).toLocaleString('en-GB')}</p></div>)}</Panel>
            <Panel title="Payment history" bodyClassName="max-h-52 overflow-y-auto space-y-2 p-3 text-sm">{paymentHistory.length===0?<p className="text-muted-foreground">No payments recorded yet.</p>:paymentHistory.map(item=><div key={item.id} className="border-b pb-2 last:border-0"><strong>£{Number(item.amount).toFixed(2)}</strong> — payment record method: {item.settlement_method}<p className="text-xs text-muted-foreground">{new Date(item.paid_at).toLocaleString('en-GB')}</p></div>)}</Panel>
          </div>
        </Panel>}
        <Panel title="Invoice Details" bodyClassName="p-4"><FieldGroup className="gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">Invoice Number<Input type="text" value={formData.invoiceNumber} readOnly/></label>
            <label className="grid gap-2 text-sm font-medium">Job Reference<Input type="text" value={formData.jobRef} readOnly/></label>
            <label className="grid gap-2 text-sm font-medium">Date<Input type="date" value={formData.date} onChange={e=>setFormData({...formData,date:e.target.value})}/></label>
            <label className="grid gap-2 text-sm font-medium">Payment Terms<NativeSelect className="w-full" value={formData.paymentTerms} onChange={e=>setFormData({...formData,paymentTerms:e.target.value as 'Pay now'|'14 days'|'30 days'})}><option value="Pay now">Pay now</option><option value="14 days">14 days</option><option value="30 days">30 days</option></NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">Due Date<Input type="date" value={formData.dueDate} readOnly/></label>
            <label className="grid gap-2 text-sm font-medium">Status<NativeSelect className="w-full" value={formData.status} onChange={e=>setFormData({...formData,status:e.target.value as CanonicalInvoiceStatus})}>{CANONICAL_INVOICE_STATUSES.map(status=><option key={status} value={status}>{status}</option>)}</NativeSelect></label>
          </div>
          <Panel title="Client Details" bodyClassName="grid gap-3 p-4">
            <label className="grid gap-2 text-sm font-medium">Client Name<Input type="text" value={formData.clientName} onChange={e=>setFormData({...formData,clientName:e.target.value})} placeholder="Client Name"/></label>
            <label className="grid gap-2 text-sm font-medium">Client Address<Textarea value={formData.clientAddress} onChange={e=>setFormData({...formData,clientAddress:e.target.value})} placeholder="Full address" rows={3}/></label>
            <label className="grid gap-2 text-sm font-medium">Client Email<Input type="email" value={formData.clientEmail} onChange={e=>setFormData({...formData,clientEmail:e.target.value})} placeholder="client@example.com"/></label>
          </Panel>
          <Panel title="Pickup Details" bodyClassName="grid gap-3 p-4">
            <label className="grid gap-2 text-sm font-medium">Pickup Location<Input type="text" value={formData.pickupLocation} onChange={e=>setFormData({...formData,pickupLocation:e.target.value})} placeholder="Pickup address"/></label>
            <label className="grid gap-2 text-sm font-medium">Pickup Date &amp; Time<Input type="datetime-local" value={formData.pickupDateTime} onChange={e=>setFormData({...formData,pickupDateTime:e.target.value})}/></label>
          </Panel>
          <Panel title="Delivery Details" bodyClassName="grid gap-3 p-4">
            <label className="grid gap-2 text-sm font-medium">Delivery Location<Input type="text" value={formData.deliveryLocation} onChange={e=>setFormData({...formData,deliveryLocation:e.target.value})} placeholder="Delivery address"/></label>
            <label className="grid gap-2 text-sm font-medium">Delivery Date &amp; Time<Input type="datetime-local" value={formData.deliveryDateTime} onChange={e=>setFormData({...formData,deliveryDateTime:e.target.value})}/></label>
            <label className="grid gap-2 text-sm font-medium">Delivery Recipient<Input type="text" value={formData.deliveryRecipient} onChange={e=>setFormData({...formData,deliveryRecipient:e.target.value})} placeholder="Recipient name"/></label>
          </Panel>
          <Panel title="Service &amp; Payment" bodyClassName="grid gap-3 p-4">
            <label className="grid gap-2 text-sm font-medium">Service Description<Textarea value={formData.serviceDescription} onChange={e=>setFormData({...formData,serviceDescription:e.target.value})} placeholder="Description of courier service provided" rows={3}/></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium">VAT Rate (%)<NativeSelect className="w-full" value={formData.vatRate} onChange={e=>setFormData({...formData,vatRate:parseInt(e.target.value) as 0|5|20})}><option value="0">0%</option><option value="5">5%</option><option value="20">20%</option></NativeSelect></label>
              <label className="grid gap-2 text-sm font-medium">Total Amount (£)<Input type="number" step="0.01" value={formData.amount} onChange={e=>setFormData({...formData,amount:parseFloat(e.target.value)||0})} placeholder="0.00"/></label>
            </div>
            <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-3"><div>Net Amount: <strong>£{formData.netAmount.toFixed(2)}</strong></div><div>VAT ({formData.vatRate}%): <strong>£{formData.vatAmount.toFixed(2)}</strong></div><div>Total: <strong>£{formData.amount.toFixed(2)}</strong></div></div>
          </Panel>
        </FieldGroup></Panel>
      </div>
      {showPreview&&<div className="min-w-0"><Panel title="Invoice Preview" bodyClassName="overflow-x-auto p-4"><div id="invoice-print-area"><InvoiceTemplate invoice={formData} showPreview={true} companySettings={companySettings}/></div></Panel></div>}
    </div>
  </PageContainer></div></ProtectedRoute>;
}
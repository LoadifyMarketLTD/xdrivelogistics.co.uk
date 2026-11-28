import { isCustomerVisibleInvoice } from '../../../../../lib/finance/invoiceVisibility';
import { NextRequest, NextResponse } from 'next/server';
import {
  getBearerToken,
  isSupabaseAdminConfigured,
  supabaseAdmin,
  supabaseValidator,
} from '../../../_lib/supabaseAdmin';
import { membershipHasCapability, resolveMembershipRole } from '../../../../../lib/membershipRole';

const respond = (status: number, payload: Record<string, unknown>) =>
  NextResponse.json(payload, { status });

const toCustomerInvoice = (invoice: Record<string, unknown>) => ({
  id: invoice.id,
  invoice_number: invoice.invoice_number,
  job_ref: invoice.job_ref,
  job_id: invoice.job_id,
  invoice_date: invoice.invoice_date,
  due_date: invoice.due_date,
  status: invoice.status,
  payment_status: invoice.payment_status,
  client_name: invoice.client_name,
  client_address: invoice.client_address,
  client_email: invoice.client_email,
  pickup_location: invoice.pickup_location,
  pickup_datetime: invoice.pickup_datetime,
  delivery_location: invoice.delivery_location,
  delivery_datetime: invoice.delivery_datetime,
  delivery_recipient: invoice.delivery_recipient,
  service_description: invoice.service_description,
  amount: invoice.amount,
  net_amount: invoice.net_amount,
  vat_amount: invoice.vat_amount,
  vat_rate: invoice.vat_rate,
  currency: invoice.currency,
  payment_terms: invoice.payment_terms,
  buyer_company_id: invoice.buyer_company_id,
  supplier_company_id: invoice.supplier_company_id,
  commercial_agreement_id: invoice.commercial_agreement_id,
  document_type: invoice.document_type,
  parent_invoice_id: invoice.parent_invoice_id,
  adjustment_reason: invoice.adjustment_reason,
  submitted_at: invoice.submitted_at,
  approved_at: invoice.approved_at,
  approved_by: invoice.approved_by,
  created_at: invoice.created_at,
  updated_at: invoice.updated_at,
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return respond(503, { error: 'Server auth is not configured.' });
  }

  const token = getBearerToken(request);
  if (!token) return respond(401, { error: 'Unauthorized.' });
  const validator = supabaseValidator ?? supabaseAdmin;
  const { data: authData, error: authError } = await validator.auth.getUser(token);
  if (authError || !authData.user) return respond(401, { error: 'Unauthorized.' });
  // Service-role reads and writes bypass RLS; require an active actor first.
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles').select('status').eq('user_id', authData.user.id).maybeSingle();
  if (profileError) return respond(500, { error: 'Finance account authority could not be verified.' });
  if (profile?.status !== 'active') return respond(403, { error: 'Active account required.' });

  const { data: memberships, error: membershipError } = await supabaseAdmin
    .from('company_memberships')
    .select('company_id, role_in_company, companies!inner(status)')
    .eq('user_id', authData.user.id)
    .eq('status', 'active')
      .eq('companies.status', 'active');
  if (membershipError) return respond(500, { error: membershipError.message });
  const companyIds = new Set((memberships ?? []).filter(membership => { const role = resolveMembershipRole(membership.role_in_company); return role && (membershipHasCapability(role, 'invoices.carrier.manage') || membershipHasCapability(role, 'invoices.customer.manage')); }).map(membership => membership.company_id as string));

  const { id } = await params;
  const { data: invoice, error } = await supabaseAdmin
    .from('invoices')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) return respond(500, { error: error.message });
  if (!invoice) return respond(404, { error: 'Invoice not found.' });

  let jobOwnerCompanyId: string | null = null;
  if (typeof invoice.job_id === 'string' && invoice.job_id) {
    const { data: job, error: jobError } = await supabaseAdmin
      .from('jobs')
      .select('company_id')
      .eq('id', invoice.job_id)
      .maybeSingle();
    if (jobError) return respond(500, { error: jobError.message });
    jobOwnerCompanyId = typeof job?.company_id === 'string' ? job.company_id : null;
  }

  const issuerAuthorised =
    companyIds.has(invoice.company_id as string) ||
    companyIds.has(invoice.supplier_company_id as string);
  const buyerAuthorised =
    companyIds.has(invoice.buyer_company_id as string) ||
    (!invoice.buyer_company_id && jobOwnerCompanyId ? companyIds.has(jobOwnerCompanyId) : false);

  if (!issuerAuthorised && !buyerAuthorised) {
    return respond(403, { error: 'This invoice is outside your company workspace.' });
  }

  if (!issuerAuthorised && buyerAuthorised && !isCustomerVisibleInvoice(invoice as Record<string, unknown>)) {
    return respond(404, { error: 'Invoice not found.' });
  }

  const [statusHistory, payments, disputes, documents] = await Promise.all([
    supabaseAdmin
      .from('invoice_status_history')
      .select('id, from_status, to_status, note, changed_at')
      .eq('invoice_id', id)
      .order('changed_at', { ascending: true }),
    supabaseAdmin
      .from('invoice_payment_history')
      .select('id, amount, currency, paid_at, settlement_method, external_reference, note')
      .eq('invoice_id', id)
      .order('paid_at', { ascending: false }),
    supabaseAdmin
      .from('invoice_disputes')
      .select('id, reason, details, status, resolution_note, created_at, resolved_at')
      .eq('invoice_id', id)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('invoice_documents')
      .select('id, doc_type, file_url, file_name, file_size_bytes, created_at')
      .eq('invoice_id', id)
      .order('created_at', { ascending: false }),
  ]);

  const firstError = statusHistory.error ?? payments.error ?? disputes.error ?? documents.error;
  if (firstError) return respond(500, { error: firstError.message });

  const safeHistory = issuerAuthorised
    ? statusHistory.data ?? []
    : (statusHistory.data ?? []).map((entry) => ({
        ...entry,
        note: entry.to_status === 'Submitted' ? 'Invoice sent to customer.' : null,
      }));

  const buyerCompanyId = typeof invoice.buyer_company_id === 'string' ? invoice.buyer_company_id : jobOwnerCompanyId;
  const buyerMembership = (memberships ?? []).find((membership) => membership.company_id === buyerCompanyId);
  const buyerRole = resolveMembershipRole(buyerMembership?.role_in_company ?? null);
  const canManageBuyerPayments = Boolean(
    buyerCompanyId && buyerRole && membershipHasCapability(buyerRole, 'payments.manage'),
  );

  let bankTransferDetails: Record<string, string> | null = null;
  if (canManageBuyerPayments && buyerAuthorised &&
      invoice.buyer_company_id === buyerCompanyId && invoice.approved_at &&
      invoice.document_type !== 'credit_note' &&
      ['approved', 'submitted', 'sent', 'overdue'].includes(String(invoice.status).toLowerCase()) &&
      ['unpaid', 'partial', 'partially_paid'].includes(String(invoice.payment_status).toLowerCase()) &&
      String(invoice.currency).toUpperCase() === 'GBP') {
    const normalize = (name: unknown, sort: unknown, account: unknown, source: string) => {
      if (typeof name !== 'string' || !name.trim() || typeof sort !== 'string' || typeof account !== 'string') return null;
      const sortCode = sort.replace(/[ -]/g, '');
      const accountNumber = account.replace(/ /g, '');
      if (!/^\d{6}$/.test(sortCode) || !/^\d{8}$/.test(accountNumber)) return null;
      return { accountName: name.trim(), sortCode, accountNumber, reference: String(invoice.invoice_number), source };
    };
    const snapshot = [invoice.bank_account_name_snapshot, invoice.bank_sort_code_snapshot, invoice.bank_account_number_snapshot];
    bankTransferDetails = normalize(snapshot[0], snapshot[1], snapshot[2], 'invoice_snapshot');
    // Never combine historical bank fields with current settings or silently replace a partial snapshot.
    if (!bankTransferDetails && snapshot.every(v => v == null || (typeof v === 'string' && !v.trim())) &&
        typeof invoice.company_id === 'string' && invoice.company_id &&
        (!invoice.supplier_company_id || invoice.supplier_company_id === invoice.company_id)) {
      const { data: settings, error: settingsError } = await supabaseAdmin.from('company_settings')
        .select('bank_account_name, bank_sort_code, bank_account_number').eq('company_id', invoice.company_id).maybeSingle();
      if (!settingsError && settings) bankTransferDetails = normalize(settings.bank_account_name, settings.bank_sort_code, settings.bank_account_number, 'current_supplier_settings');
    }
  }

  return respond(200, {
    invoice: issuerAuthorised ? invoice : toCustomerInvoice(invoice as Record<string, unknown>),
    statusHistory: safeHistory,
    payments: payments.data ?? [],
    disputes: disputes.data ?? [],
    documents: documents.data ?? [],
    bankTransferDetails,
    viewerContext: {
      isIssuer: issuerAuthorised,
      isBuyer: Boolean(buyerCompanyId && companyIds.has(buyerCompanyId)),
      buyerCompanyId,
      canManageBuyerPayments,
    },
  });
}

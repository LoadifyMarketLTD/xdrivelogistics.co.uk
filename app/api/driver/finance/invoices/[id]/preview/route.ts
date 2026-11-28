import { Buffer } from 'node:buffer';
import { PDFDocument } from 'pdf-lib';
import { NextRequest, NextResponse } from 'next/server';
import { buildInvoicePdf } from '../../../../../../../lib/server/ownerInvoicePdf';
import { loadInvoicePdfContext } from '../../../../../../../lib/server/ownerInvoicePdfContext';
import { loadReserveApprovedChargeLines } from '../../../../../../../lib/server/reserveInvoiceChargeLines';
import {
  normalizeInvoiceVatTreatment,
  validateInvoiceVatTotals,
} from '../../../../../../../lib/invoiceVat';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../../../../_lib/supabaseAdmin';
import { requireDriverFinanceAccess } from '../../../_lib/financeAccess';

export const runtime = 'nodejs';

const respond = (status: number, payload: Record<string, unknown>) =>
  NextResponse.json(payload, { status });

const cleanText = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

const cleanFileName = (value: string) =>
  value.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').slice(0, 120) || 'invoice';

const cleanServiceDescription = (value: unknown) => {
  const raw = cleanText(value);
  if (!raw) return 'Transport service';
  if (!raw.startsWith('{') && !raw.startsWith('[')) return raw.slice(0, 500);
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const vehicle = cleanText(parsed.vehicle);
    const cargo = cleanText(parsed.cargo);
    return ['Transport service', vehicle, cargo].filter(Boolean).join(' · ').slice(0, 500);
  } catch {
    return 'Transport service';
  }
};

async function resolvePreviewer(request: NextRequest, invoiceId: string) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return null;
  const access = await requireDriverFinanceAccess(request);
  if (!access.ok) return null;

  const { data: invoice, error: invoiceError } = await supabaseAdmin
    .from('invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('company_id', access.context.companyId)
    .maybeSingle();
  if (invoiceError) throw new Error(invoiceError.message);
  if (!invoice || typeof invoice.company_id !== 'string') return null;

  return { companyId: access.context.companyId, invoice };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return respond(503, { error: 'Server auth is not configured.' });
  }

  const { id } = await params;
  let previewer: Awaited<ReturnType<typeof resolvePreviewer>>;
  try {
    previewer = await resolvePreviewer(request, id);
  } catch (reason) {
    return respond(500, { error: reason instanceof Error ? reason.message : 'Invoice access could not be verified.' });
  }
  if (!previewer) return respond(403, { error: 'You do not have access to preview this invoice.' });

  const invoice = previewer.invoice;
  const { data: company, error: companyError } = await supabaseAdmin
    .from('companies')
    .select('name, address_line1, address_line2, city, postcode, company_number, vat_number, xd_id')
    .eq('id', previewer.companyId)
    .maybeSingle();
  if (companyError) return respond(500, { error: companyError.message });
  if (!company) return respond(422, { error: 'Invoice issuer company details are missing.' });

  const companyName = cleanText(company.name);
  const invoiceNumber = cleanText(invoice.invoice_number);
  const jobReference = cleanText(invoice.job_ref);
  if (!companyName || !invoiceNumber || !jobReference) {
    return respond(422, { error: 'Invoice header data is incomplete.' });
  }

  const netAmount = Number(invoice.net_amount);
  const vatAmount = Number(invoice.vat_amount);
  const vatRate = Number(invoice.vat_rate);
  const totalAmount = Number(invoice.amount);
  const vatTreatment = normalizeInvoiceVatTreatment(invoice.vat_treatment);
  if (!vatTreatment || !validateInvoiceVatTotals({
    netAmount,
    vatAmount,
    vatRate,
    totalAmount,
    treatment: vatTreatment,
  })) {
    return respond(422, { error: 'Invoice VAT treatment/totals are invalid. Fix the Draft before previewing.' });
  }

  const issuerVatNumber = cleanText(invoice.issuer_vat_number_snapshot)
    || cleanText(company.vat_number)
    || null;
  const customerVatNumber = cleanText(invoice.customer_vat_number_snapshot) || null;
  if (vatTreatment !== 'not_registered' && !issuerVatNumber) {
    return respond(422, { error: 'This VAT treatment requires the issuer VAT registration number.' });
  }
  if (vatTreatment === 'reverse_charge' && invoice.buyer_company_id && !customerVatNumber) {
    return respond(422, { error: 'Reverse-charge invoice requires the buyer VAT registration number.' });
  }

  const issuerAddress = [company.address_line1, company.address_line2, company.city, company.postcode]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(', ');

  let pdfContext: Awaited<ReturnType<typeof loadInvoicePdfContext>>;
  try { pdfContext = await loadInvoicePdfContext({
    supabase: supabaseAdmin,
    companyId: previewer.companyId,
    jobId: typeof invoice.job_id === 'string' ? invoice.job_id : null,
    requirePod: Boolean(invoice.job_id),
  }); } catch (reason) {
    return respond(409, { error: reason instanceof Error ? reason.message : 'Invoice evidence could not be verified.' });
  }

  let pdfBytes: Uint8Array;
  try {
    const approvedChargeBreakdown=await loadReserveApprovedChargeLines(supabaseAdmin, invoice, previewer.companyId);
    pdfBytes = await buildInvoicePdf({
      approvedChargeBreakdown,
      invoiceNumber,
      jobReference,
      invoiceDate: cleanText(invoice.invoice_date, new Date().toISOString().slice(0, 10)),
      dueDate: cleanText(invoice.due_date, new Date().toISOString().slice(0, 10)),
      issuerName: companyName,
      issuerAddress,
      issuerCompanyNumber: cleanText(invoice.issuer_company_number_snapshot) || company.company_number as string | null,
      issuerVatNumber,
      issuerXdId: cleanText(invoice.issuer_xd_id_snapshot) || cleanText(company.xd_id) || null,
      issuerEmail: pdfContext.issuerEmail,
      issuerPhone: pdfContext.issuerPhone,
      issuerWebsite: pdfContext.issuerWebsite,
      clientName: cleanText(invoice.client_name, 'Customer'),
      clientAddress: invoice.client_address as string | null,
      clientEmail: invoice.client_email as string | null,
      customerCompanyNumber: cleanText(invoice.customer_company_number_snapshot) || null,
      customerVatNumber,
      customerXdId: cleanText(invoice.customer_xd_id_snapshot) || null,
      customerReference: cleanText(invoice.customer_ref) || null,
      loadId: cleanText(invoice.load_id) || null,
      orderedAt: cleanText(invoice.ordered_at) || null,
      leftAt: pdfContext.leftAt || cleanText(invoice.left_at) || null,
      deliveryNotes: pdfContext.deliveryNotes || cleanText(invoice.delivery_notes) || null,
      pickupLocation: invoice.pickup_location as string | null,
      pickupDateTime: pdfContext.pickupDateTime ?? invoice.pickup_datetime as string | null,
      deliveryLocation: invoice.delivery_location as string | null,
      serviceDate: cleanText(invoice.delivered_at) || pdfContext.deliveredAt || null,
      deliveredAt: pdfContext.deliveredAt || cleanText(invoice.delivered_at) || null,
      deliveryDateTime: pdfContext.deliveryDateTime || cleanText(invoice.delivered_at) || cleanText(invoice.delivery_datetime) || null,
      recipientName: pdfContext.recipientName || cleanText(invoice.delivery_recipient) || cleanText(invoice.recipient_name) || null,
      cargoDescription: pdfContext.cargoDescription || cleanText(invoice.cargo_summary) || null,
      vehicleDescription: pdfContext.vehicleDescription || ([cleanText(invoice.vehicle_type), cleanText(invoice.vehicle_registration)].filter(Boolean).join(' · ') || null),
      serviceDescription: cleanServiceDescription(invoice.service_description),
      bankAccountName: pdfContext.bankAccountName,
      bankSortCode: pdfContext.bankSortCode,
      bankAccountNumber: pdfContext.bankAccountNumber,
      paypalEmail: pdfContext.paypalEmail,
      logoBytes: pdfContext.logoBytes,
      evidenceImages: pdfContext.evidenceImages,
      signatureAttestation: pdfContext.signatureAttestation,
      podSummary: pdfContext.podSummary,
      podDetails: pdfContext.podDetails,
      podHandover: pdfContext.podHandover,
      podSignatureDataUrl: pdfContext.podSignatureDataUrl,
      podDeliveryPhotoCount: pdfContext.podDeliveryPhotoCount,
      netAmount,
      vatAmount,
      vatRate,
      vatTreatment,
      totalAmount,
      currency: cleanText(invoice.currency, 'GBP'),
      paymentTerms: invoice.payment_terms as string | null,
    });
  } catch (reason) {
    return respond(500, { error: reason instanceof Error ? reason.message : 'Invoice PDF preview could not be generated.' });
  }

  if (!pdfBytes.byteLength || pdfBytes.byteLength > 10 * 1024 * 1024) {
    return respond(500, { error: 'Generated preview is empty or exceeds the 10 MB limit.' });
  }

  const combined = await PDFDocument.load(pdfBytes).catch(() => null);
  if (!combined || combined.getPageCount() < (invoice.job_id ? 3 : 1)) return respond(409, { error: 'Invoice or POD preview is incomplete.' });
  const previewKind = request.nextUrl.searchParams.get('document') === 'pod' ? 'pod' : 'invoice';
  if (previewKind === 'pod' && !invoice.job_id) return respond(404, { error: 'This invoice has no associated POD.' });
  const invoicePageCount = Number(combined.getSubject()?.match(/^XDrive invoice pages: (\d+)$/)?.[1]);
  if (!Number.isInteger(invoicePageCount) || invoicePageCount < 1 || invoicePageCount > combined.getPageCount() || (invoice.job_id && combined.getPageCount()-invoicePageCount < 2)) return respond(409, {error:'Invalid invoice/POD page boundary.'});
  const selected = await PDFDocument.create();
  const pageIndexes = previewKind === 'pod' ? combined.getPageIndices().slice(invoicePageCount) : combined.getPageIndices().slice(0, invoicePageCount);
  const selectedPages = await selected.copyPages(combined, pageIndexes);
  selectedPages.forEach((page) => selected.addPage(page));
  const selectedBytes = await selected.save();
  return new NextResponse(Buffer.from(selectedBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${cleanFileName(invoiceNumber)}-${previewKind}-preview.pdf"`,
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

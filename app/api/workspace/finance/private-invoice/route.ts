import { NextRequest, NextResponse } from 'next/server';
import { getBearerToken, isSupabaseAdminConfigured, supabaseAdmin, supabaseValidator } from '../../../_lib/supabaseAdmin';
import { toLegacyInvoiceStatusForDb } from '../../../../../lib/invoiceStatus';

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const companyUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return json(503, { error: 'Finance unavailable.' });
  const db = supabaseAdmin;
  const token = getBearerToken(request);
  if (!token) return json(401, { error: 'Unauthorized.' });
  const auth = await (supabaseValidator ?? db).auth.getUser(token);
  if (auth.error || !auth.data.user) return json(401, { error: 'Unauthorized.' });
  const user = auth.data.user;
  let body: Record<string, unknown>;
  try { body = await request.json(); if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error(); } catch { return json(400, { error: 'Invalid request.' }); }
  const company = clean(body.company_id), id = clean(body.idempotency_key);
  if (!companyUuid.test(company) || !uuid.test(id)) return json(400, { error: 'Invalid company or request identity.' });
  const [profile, membership, issuer] = await Promise.all([
    db.from('profiles').select('status').eq('user_id', user.id).maybeSingle(),
    db.from('company_memberships').select('role_in_company').eq('user_id', user.id).eq('company_id', company).eq('status', 'active').maybeSingle(),
    db.from('companies').select('status,vat_number').eq('id', company).maybeSingle(),
  ]);
  if (profile.error || membership.error || issuer.error) return json(503, { error: 'Authority unavailable.' });
  if (profile.data?.status !== 'active' || !['owner','admin'].includes(String(membership.data?.role_in_company)) || issuer.data?.status !== 'active') return json(403, { error: 'Active company owner or administrator required.' });
  const name = clean(body.client_name), email = clean(body.client_email), address = clean(body.client_address), service = clean(body.service_description), ref = clean(body.job_ref);
  const net = body.net_amount, vat = body.vat_rate, terms = body.payment_days;
  if (!name || name.length > 200 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !address || address.length > 500 || !service || service.length > 500 || ref.length > 100 || typeof net !== 'number' || !Number.isFinite(net) || net <= 0 || net > 1000000 || round(net) !== net || typeof vat !== 'number' || ![0,5,20].includes(vat) || typeof terms !== 'number' || ![0,7,14,21,30,45,60].includes(terms)) return json(400, { error: 'Invalid invoice details.' });
  if (vat > 0 && !clean(issuer.data.vat_number)) return json(422, { error: 'VAT registration required to charge VAT.' });
  const tax = round(net * vat / 100), gross = round(net + tax);
  const date = new Date();
  const invoiceDate = date.toISOString().slice(0,10);
  date.setUTCDate(date.getUTCDate() + terms);
  const due = date.toISOString().slice(0,10);
  const lookup = async () => db.from('invoices').select('id,invoice_number,status,company_id,created_by,invoice_origin,client_name,client_email,client_address,service_description,job_ref,net_amount,vat_rate,payment_terms').eq('id',id).maybeSingle();
  const existingResponse = (row: Record<string, unknown>) => {
    if (row.company_id !== company || row.created_by !== user.id || row.invoice_origin !== 'manual' || row.client_name !== name || row.client_email !== email || row.client_address !== address || row.service_description !== service || row.job_ref !== (ref || row.invoice_number) || Number(row.net_amount) !== net || Number(row.vat_rate) !== vat || row.payment_terms !== terms + ' days') return json(409, { error: 'Request identity already used.' });
    return json(200, { invoice: { id: row.id, invoice_number: row.invoice_number, status: row.status } });
  };
  const existing = await lookup();
  if (existing.error) return json(503, { error: 'Invoice identity could not be verified.' });
  if (existing.data) return existingResponse(existing.data);
  const number = await db.rpc('next_invoice_number', { p_company_id: company });
  if (number.error || typeof number.data !== 'string' || !number.data.trim()) return json(503, { error: 'Invoice numbering unavailable.' });
  const inserted = await db.from('invoices').insert({
    id, company_id: company, created_by: user.id, invoice_number: number.data,
    job_ref: ref || number.data, job_id: null, invoice_date: invoiceDate, due_date: due,
    status: toLegacyInvoiceStatusForDb('Draft'), client_name: name, client_email: email, client_address: address,
    service_description: service, amount: gross, net_amount: net, vat_amount: tax, vat_rate: vat,
    currency: 'GBP', payment_terms: terms + ' days', payment_status: 'unpaid', invoice_origin: 'manual', late_fee: 0,
  }).select('id,invoice_number,status').single();
  if (inserted.error) {
    if (inserted.error.code === '23505') {
      const retry = await lookup();
      if (!retry.error && retry.data) return existingResponse(retry.data);
    }
    return json(503, { error: 'Invoice creation could not be confirmed. Retry with the same request identity.' });
  }
  return json(201, { invoice: inserted.data });
}

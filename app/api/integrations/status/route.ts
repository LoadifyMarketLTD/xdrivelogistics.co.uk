import { NextRequest, NextResponse } from 'next/server';

import { isCompanyCapabilityContext, requireCompanyCapability } from '../../admin/_lib/requireCompanyCapability';
import { isStripeServerConfigured, stripeRequest } from '../../_lib/stripeServer';
import { supabaseAdmin } from '../../_lib/supabaseAdmin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const json = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

const present = (...names: string[]) => names.some((name) => Boolean(process.env[name]?.trim()));

/** Whether each server integration has its configuration. Values, names and hosts never leave the server. */
const configuration = () => ({
  xdrive_api: true,
  supabase: Boolean(supabaseAdmin),
  stripe: isStripeServerConfigured,
  email: present('RESEND_API_KEY'),
  maps: present('MAPBOX_ACCESS_TOKEN', 'GOOGLE_MAPS_API_KEY'),
  companies_house: present('COMPANIES_HOUSE_API_KEY'),
  telematics: present('TELEMATICS_INGEST_SECRETS_JSON', 'TELEMATICS_INGEST_SECRET'),
});

const companyFrom = (request: NextRequest) => new URL(request.url).searchParams.get('companyId')?.trim().slice(0, 80) ?? '';

export async function GET(request: NextRequest) {
  const actor = await requireCompanyCapability(request, companyFrom(request), {
    anyOf: ['settings.manage', 'payments.manage', 'invoices.customer.manage', 'invoices.carrier.manage'],
  });
  if (!isCompanyCapabilityContext(actor)) return actor;
  return json(200, { configured: configuration(), checkedAt: new Date().toISOString() });
}

/** Read-only probes, run only on request by a company owner or administrator. */
export async function POST(request: NextRequest) {
  const actor = await requireCompanyCapability(request, companyFrom(request), 'company.manage');
  if (!isCompanyCapabilityContext(actor)) return actor;

  const body = (await request.json().catch(() => null)) as { service?: unknown } | null;
  const service = body?.service;
  if (service !== 'supabase' && service !== 'stripe') return json(400, { error: 'This service has no connection test.' });
  if (!configuration()[service]) return json(200, { ok: false, latencyMs: null, message: 'Not configured on the server.' });

  const started = Date.now();
  try {
    if (service === 'supabase') {
      const { data, error } = await supabaseAdmin!.from('companies').select('id').eq('id', actor.companyId).maybeSingle();
      if (error || !data) throw new Error('The company record could not be read.');
    } else {
      await stripeRequest('/balance');
    }
    return json(200, { ok: true, latencyMs: Date.now() - started, message: service === 'supabase' ? 'Your company record was read.' : 'Stripe accepted the server key.' });
  } catch {
    // Provider error text can carry account detail, so it stays on the server.
    return json(200, { ok: false, latencyMs: Date.now() - started, message: 'The service did not accept the read request.' });
  }
}

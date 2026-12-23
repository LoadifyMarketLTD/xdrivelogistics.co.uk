import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { getBearerToken, isSupabaseAdminConfigured, supabaseAdmin, supabaseValidator } from '../../../_lib/supabaseAdmin';
import { BRIDGE_HEADERS, herculesBridgeConfig, isProtectedPlatformRole, verifyHerculesRequestToken } from '../../../../../lib/server/herculesBridge';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: BRIDGE_HEADERS });
const bodySchema = z.object({ herculesIdToken: z.string().min(1).max(16384) });

/**
 * Links a Hercules Auth identity to the signed-in XDrive account.
 *
 * Both sides must prove themselves in the same request: the caller's own XDrive
 * Supabase session (Authorization: Bearer) and a valid Hercules ID token. There
 * is deliberately no email-based auto-linking, so a matching email address can
 * never take over an XDrive account.
 *
 * DELETE revokes the caller's link(s).
 */
type CallerResult = { ok: true; userId: string } | { ok: false; error: NextResponse };

async function xdriveUser(request: NextRequest): Promise<CallerResult> {
  if (!isSupabaseAdminConfigured || !supabaseAdmin || !supabaseValidator) return { ok: false, error: json(503, { error: 'Account linking is temporarily unavailable.' }) };
  const token = getBearerToken(request);
  if (!token) return { ok: false, error: json(401, { error: 'Missing bearer token.' }) };
  const { data, error } = await supabaseValidator.auth.getUser(token);
  if (error || !data.user) return { ok: false, error: json(401, { error: 'Invalid session.' }) };
  const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('role, status').eq('user_id', data.user.id).maybeSingle();
  if (profileError) return { ok: false, error: json(503, { error: 'Account could not be verified.' }) };
  if (!profile || String(profile.status ?? '').toLowerCase() !== 'active') return { ok: false, error: json(403, { error: 'Active account required.' }) };
  if (isProtectedPlatformRole(profile.role)) return { ok: false, error: json(403, { error: 'Platform owner accounts cannot be linked to the Hercules console.' }) };
  return { ok: true, userId: data.user.id };
}

export async function POST(request: NextRequest) {
  const config = herculesBridgeConfig();
  if (!config) return json(503, { error: 'The Hercules console bridge is not enabled.' });
  const user = await xdriveUser(request);
  if (!user.ok) return user.error;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: 'Hercules ID token is required.' });
  const verified = await verifyHerculesRequestToken(parsed.data.herculesIdToken, config);
  if (!verified.ok) return json(verified.status, { error: verified.error });

  const { tokenIdentifier, email } = verified.identity;
  const { data: existing, error: existingError } = await supabaseAdmin!
    .from('hercules_identity_links')
    .select('user_id, revoked_at')
    .eq('token_identifier', tokenIdentifier)
    .maybeSingle();
  if (existingError) return json(503, { error: 'Account link could not be checked.' });
  if (existing && !existing.revoked_at && existing.user_id !== user.userId) {
    return json(409, { error: 'This Hercules sign-in is already linked to another XDrive account.' });
  }

  const { error: upsertError } = await supabaseAdmin!.from('hercules_identity_links').upsert(
    { token_identifier: tokenIdentifier, user_id: user.userId, hercules_email: email, linked_at: new Date().toISOString(), revoked_at: null },
    { onConflict: 'token_identifier' },
  );
  if (upsertError) return json(500, { error: 'Account link could not be saved.' });
  return json(200, { linked: true });
}

export async function DELETE(request: NextRequest) {
  const user = await xdriveUser(request);
  if (!user.ok) return user.error;
  const { error } = await supabaseAdmin!
    .from('hercules_identity_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', user.userId)
    .is('revoked_at', null);
  if (error) return json(500, { error: 'Account link could not be revoked.' });
  return json(200, { linked: false });
}

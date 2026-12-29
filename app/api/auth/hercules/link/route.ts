import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { bearerBridgeAccount } from '../../../_lib/herculesAccount';
import { BRIDGE_HEADERS, herculesBridgeConfig, verifyHerculesRequestToken } from '../../../../../lib/server/herculesBridge';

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
 * never take over an XDrive account. The settings screen uses the one-time code
 * flow instead (link-code + link/redeem).
 *
 * GET lists the caller's active links. DELETE revokes them.
 */
export async function GET(request: NextRequest) {
  const user = await bearerBridgeAccount(request);
  if (!user.ok) return json(user.status, { error: user.error });
  const { data, error } = await supabaseAdmin!
    .from('hercules_identity_links')
    .select('hercules_email, linked_at, last_exchanged_at')
    .eq('user_id', user.userId)
    .is('revoked_at', null);
  if (error) return json(503, { error: 'Account links could not be loaded.' });
  const links = (Array.isArray(data) ? data : []).map((row: { hercules_email: string | null; linked_at: string; last_exchanged_at: string | null }) => ({
    email: row.hercules_email,
    linkedAt: row.linked_at,
    lastUsedAt: row.last_exchanged_at,
  }));
  return json(200, { enabled: herculesBridgeConfig() !== null, linked: links.length > 0, links });
}

export async function POST(request: NextRequest) {
  const config = herculesBridgeConfig();
  if (!config) return json(503, { error: 'The Hercules console bridge is not enabled.' });
  const user = await bearerBridgeAccount(request);
  if (!user.ok) return json(user.status, { error: user.error });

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

  const values = { token_identifier: tokenIdentifier, user_id: user.userId, hercules_email: email, linked_at: new Date().toISOString(), revoked_at: null };
  // Never overwrite a different active owner, even if another request links concurrently.
  const write = existing
    ? await supabaseAdmin!.from('hercules_identity_links').update(values)
        .eq('token_identifier', tokenIdentifier)
        .eq('user_id', existing.user_id)
        .filter('revoked_at', existing.revoked_at ? 'eq' : 'is', existing.revoked_at ?? null)
        .select('token_identifier').maybeSingle()
    : await supabaseAdmin!.from('hercules_identity_links').insert(values)
        .select('token_identifier').maybeSingle();
  if (write.error?.code === '23505' || (!write.error && !write.data)) {
    return json(409, { error: 'Account link changed concurrently. Please retry.' });
  }
  if (write.error) return json(500, { error: 'Account link could not be saved.' });
  return json(200, { linked: true });
}

export async function DELETE(request: NextRequest) {
  const user = await bearerBridgeAccount(request);
  if (!user.ok) return json(user.status, { error: user.error });
  const { error } = await supabaseAdmin!.rpc('revoke_hercules_bridge_sessions', { p_user_id: user.userId });
  if (error) return json(500, { error: 'Account link could not be revoked.' });
  return json(200, { linked: false });
}

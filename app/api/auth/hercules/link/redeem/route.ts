import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { supabaseAdmin } from '../../../../_lib/supabaseAdmin';
import { activeBridgeAccount } from '../../../../_lib/herculesAccount';
import { BRIDGE_HEADERS, herculesBridgeConfig, verifyHerculesRequestToken } from '../../../../../../lib/server/herculesBridge';
import { hashLinkCode, normalizeLinkCode } from '../../../../../../lib/server/herculesLinkCode';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: BRIDGE_HEADERS });
const bodySchema = z.object({ herculesIdToken: z.string().min(1).max(16384), code: z.string().min(1).max(64) });
const INVALID_CODE = 'This link code is invalid, already used or expired. Generate a new one in XDrive settings.';

/**
 * Redeems a one-time link code from the Hercules console (server-to-server).
 * The Hercules ID token proves the console identity; the code proves the XDrive
 * account holder generated it while signed in. The XDrive user always comes
 * from the code row, never from the request.
 */
export async function POST(request: NextRequest) {
  const config = herculesBridgeConfig();
  if (!config) return json(503, { error: 'The Hercules console bridge is not enabled.' });

  if (!supabaseAdmin) return json(503, { error: 'Account linking is temporarily unavailable.' });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: 'Hercules ID token and link code are required.' });
  const code = normalizeLinkCode(parsed.data.code);
  if (!code) return json(400, { error: INVALID_CODE });

  // Verify the console identity before touching the code, so a bad token cannot burn it.
  const verified = await verifyHerculesRequestToken(parsed.data.herculesIdToken, config);
  if (!verified.ok) return json(verified.status, { error: verified.error });

  // Atomic single use: only an unconsumed, unexpired row is claimed.
  const nowIso = new Date().toISOString();
  const { data: claimed, error: claimError } = await supabaseAdmin!
    .from('hercules_link_codes')
    .update({ consumed_at: nowIso })
    .eq('code_hash', hashLinkCode(code))
    .is('consumed_at', null)
    .gt('expires_at', nowIso)
    .select('user_id')
    .maybeSingle();
  if (claimError) return json(503, { error: 'Link code could not be checked.' });
  if (!claimed?.user_id) return json(400, { error: INVALID_CODE });

  // Re-check the account at redeem time (it may have been suspended or promoted since).
  const account = await activeBridgeAccount(String(claimed.user_id));
  if (!account.ok) return json(account.status, { error: account.error });

  const { tokenIdentifier, email } = verified.identity;
  const { data: existing, error: existingError } = await supabaseAdmin!
    .from('hercules_identity_links')
    .select('user_id, revoked_at')
    .eq('token_identifier', tokenIdentifier)
    .maybeSingle();
  if (existingError) return json(503, { error: 'Account link could not be checked.' });
  if (existing && !existing.revoked_at && existing.user_id !== account.userId) {
    return json(409, { error: 'This Hercules sign-in is already linked to another XDrive account.' });
  }

  const values = { token_identifier: tokenIdentifier, user_id: account.userId, hercules_email: email, linked_at: nowIso, revoked_at: null };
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

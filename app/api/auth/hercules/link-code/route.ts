import { NextRequest, NextResponse } from 'next/server';

import { supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { bearerBridgeAccount } from '../../../_lib/herculesAccount';
import { BRIDGE_HEADERS, herculesBridgeConfig } from '../../../../../lib/server/herculesBridge';
import { LINK_CODE_TTL_MS, generateLinkCode, hashLinkCode, normalizeLinkCode } from '../../../../../lib/server/herculesLinkCode';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: BRIDGE_HEADERS });

/**
 * Issues a one-time link code for the signed-in XDrive user. The user types it
 * into the Hercules console, which redeems it with its own verified Hercules ID
 * token (POST /api/auth/hercules/link/redeem). Any earlier unused code for the
 * same user is cancelled, so at most one code is live per account.
 */
export async function POST(request: NextRequest) {
  if (!herculesBridgeConfig()) return json(503, { error: 'The Hercules console bridge is not enabled.' });
  const user = await bearerBridgeAccount(request);
  if (!user.ok) return json(user.status, { error: user.error });

  const now = new Date();
  const { error: cancelError } = await supabaseAdmin!
    .from('hercules_link_codes')
    .update({ consumed_at: now.toISOString() })
    .eq('user_id', user.userId)
    .is('consumed_at', null);
  if (cancelError) return json(503, { error: 'Link code could not be created.' });

  const code = generateLinkCode();
  const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS).toISOString();
  const { error } = await supabaseAdmin!
    .from('hercules_link_codes')
    .insert({ code_hash: hashLinkCode(normalizeLinkCode(code)!), user_id: user.userId, expires_at: expiresAt });
  if (error) return json(503, { error: 'Link code could not be created.' });
  return json(200, { code, expiresAt });
}

import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { isSupabaseAdminConfigured, supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { BRIDGE_HEADERS, herculesBridgeConfig, isProtectedPlatformRole, verifyHerculesRequestToken } from '../../../../../lib/server/herculesBridge';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: BRIDGE_HEADERS });
const bodySchema = z.object({ herculesIdToken: z.string().min(1).max(16384) });

/**
 * A fresh anon client per exchange. Redeeming the one-time token on a shared
 * module client would leave that user's session in its memory for later calls.
 */
function sessionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/**
 * Exchanges a verified Hercules Auth ID token for a normal XDrive Supabase
 * session for the linked account.
 *
 * - Called server-to-server by the Hercules console backend only; the token is
 *   never accepted from a query string or cookie.
 * - Requires an explicit, unrevoked link (see ../link). No link: 403.
 * - Issues a standard Supabase session, so every existing route, membership
 *   check and RLS policy applies unchanged. No new role or permission exists.
 * - Platform owner (Super Admin) and inactive accounts are refused.
 * - generateLink with type "magiclink" sends no email; the hashed token is
 *   redeemed immediately server-side and never returned to the caller.
 */
export async function POST(request: NextRequest) {
  const config = herculesBridgeConfig();
  if (!config) return json(503, { error: 'The Hercules console bridge is not enabled.' });
  const otpClient = sessionClient();
  if (!isSupabaseAdminConfigured || !supabaseAdmin || !otpClient) return json(503, { error: 'Sign-in exchange is temporarily unavailable.' });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: 'Hercules ID token is required.' });
  const verified = await verifyHerculesRequestToken(parsed.data.herculesIdToken, config);
  if (!verified.ok) return json(verified.status, { error: verified.error });

  const { data: link, error: linkError } = await supabaseAdmin
    .from('hercules_identity_links')
    .select('user_id, revoked_at')
    .eq('token_identifier', verified.identity.tokenIdentifier)
    .maybeSingle();
  if (linkError) return json(503, { error: 'Account link could not be checked.' });
  if (!link || link.revoked_at) return json(403, { error: 'This Hercules sign-in is not linked to an XDrive account.', code: 'NOT_LINKED' });

  const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('role, status').eq('user_id', link.user_id).maybeSingle();
  if (profileError) return json(503, { error: 'Account could not be verified.' });
  if (!profile || String(profile.status ?? '').toLowerCase() !== 'active') return json(403, { error: 'Active account required.' });
  if (isProtectedPlatformRole(profile.role)) return json(403, { error: 'Platform owner accounts cannot use the Hercules console.' });

  const { data: authUser, error: userError } = await supabaseAdmin.auth.admin.getUserById(link.user_id);
  const email = authUser?.user?.email;
  if (userError || !email) return json(503, { error: 'Account could not be verified.' });

  const { data: generated, error: generateError } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = generated?.properties?.hashed_token;
  if (generateError || !tokenHash) return json(503, { error: 'Session could not be issued.' });

  const { data: session, error: verifyError } = await otpClient.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  if (verifyError || !session.session || session.user?.id !== link.user_id) return json(503, { error: 'Session could not be issued.' });

  // Only inspect the session identifier of the token issued by Supabase itself.
  let sessionId: string;
  try {
    const claims = JSON.parse(Buffer.from(session.session.access_token.split('.')[1], 'base64url').toString('utf8'));
    sessionId = claims.session_id;
    if (typeof sessionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) throw new Error('Invalid session identifier');
  } catch {
    await supabaseAdmin.auth.admin.signOut(session.session.access_token, 'local');
    return json(503, { error: 'Session could not be registered.' });
  }
  const { error: registrationError } = await supabaseAdmin.rpc('register_hercules_bridge_session', {
    p_session_id: sessionId, p_token_identifier: verified.identity.tokenIdentifier, p_user_id: link.user_id,
  });
  if (registrationError) {
    await supabaseAdmin.auth.admin.signOut(session.session.access_token, 'local');
    return json(503, { error: 'Session could not be registered.' });
  }

  await supabaseAdmin.from('hercules_identity_links').update({ last_exchanged_at: new Date().toISOString() }).eq('token_identifier', verified.identity.tokenIdentifier);

  return json(200, {
    accessToken: session.session.access_token,
    refreshToken: session.session.refresh_token,
    expiresAt: session.session.expires_at ?? null,
    userId: link.user_id,
  });
}

import type { NextRequest } from 'next/server';

import { getBearerToken, isSupabaseAdminConfigured, supabaseAdmin, supabaseValidator } from './supabaseAdmin';
import { isProtectedPlatformRole } from '../../../lib/server/herculesBridge';

export type BridgeAccount = { ok: true; userId: string } | { ok: false; status: 401 | 403 | 503; error: string };

/** The user must have an active profile and must not be the protected platform owner. */
export async function activeBridgeAccount(userId: string): Promise<BridgeAccount> {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return { ok: false, status: 503, error: 'Account linking is temporarily unavailable.' };
  const { data: profile, error } = await supabaseAdmin.from('profiles').select('role, status').eq('user_id', userId).maybeSingle();
  if (error) return { ok: false, status: 503, error: 'Account could not be verified.' };
  if (!profile || String(profile.status ?? '').toLowerCase() !== 'active') return { ok: false, status: 403, error: 'Active account required.' };
  if (isProtectedPlatformRole(profile.role)) return { ok: false, status: 403, error: 'Platform owner accounts cannot be linked to the Hercules console.' };
  return { ok: true, userId };
}

/** Resolves the caller from their own XDrive Supabase session (Authorization: Bearer). */
export async function bearerBridgeAccount(request: NextRequest): Promise<BridgeAccount> {
  if (!isSupabaseAdminConfigured || !supabaseAdmin || !supabaseValidator) return { ok: false, status: 503, error: 'Account linking is temporarily unavailable.' };
  const token = getBearerToken(request);
  if (!token) return { ok: false, status: 401, error: 'Missing bearer token.' };
  const { data, error } = await supabaseValidator.auth.getUser(token);
  if (error || !data.user) return { ok: false, status: 401, error: 'Invalid session.' };
  return activeBridgeAccount(data.user.id);
}

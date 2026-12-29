import { HerculesTokenError, verifyHerculesIdToken, type HerculesIdentity } from './herculesIdToken';

/**
 * Configuration for the Hercules native console bridge. The bridge is OFF
 * unless HERCULES_BRIDGE_ENABLED is exactly "true" and both OIDC values are
 * set, so merging this code changes nothing in any environment by itself.
 */
export type HerculesBridgeConfig = { issuer: string; audience: string };

export function herculesBridgeConfig(env: Record<string, string | undefined> = process.env): HerculesBridgeConfig | null {
  if (env.HERCULES_BRIDGE_ENABLED?.trim() !== 'true') return null;
  const issuer = env.HERCULES_OIDC_ISSUER?.trim() ?? '';
  const audience = env.HERCULES_OIDC_CLIENT_ID?.trim() ?? '';
  if (!issuer.startsWith('https://') || !audience) return null;
  return { issuer, audience };
}

/** Platform owner (Super Admin) accounts are protected and never bridged. */
export const isProtectedPlatformRole = (role: unknown) => String(role ?? '').trim().toLowerCase() === 'owner';

export type VerifiedHercules = { ok: true; identity: HerculesIdentity } | { ok: false; status: 400 | 401 | 503; error: string };

export async function verifyHerculesRequestToken(raw: unknown, config: HerculesBridgeConfig, fetchImpl?: typeof fetch): Promise<VerifiedHercules> {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, status: 400, error: 'Hercules ID token is required.' };
  try {
    return { ok: true, identity: await verifyHerculesIdToken(raw.trim(), { ...config, fetchImpl }) };
  } catch (error) {
    if (error instanceof HerculesTokenError && error.code === 'discovery_failed') return { ok: false, status: 503, error: 'Hercules sign-in could not be verified right now.' };
    return { ok: false, status: 401, error: 'Invalid Hercules session.' };
  }
}

export const BRIDGE_HEADERS = { 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache' } as const;

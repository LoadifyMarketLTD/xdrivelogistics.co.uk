/**
 * Verifies a Hercules Auth OpenID Connect ID token (the Hercules native
 * console's sign-in) without third-party dependencies, using Web Crypto.
 *
 * Security rules:
 * - Only RS256 and ES256 are accepted; "none" and HMAC algorithms are refused.
 * - Keys come from the issuer's own discovery document over HTTPS, and the
 *   JWKS URL must be on the issuer's host.
 * - iss, aud (and azp when several audiences), exp, nbf and iat are enforced.
 *
 * The result is identity only. It grants nothing in XDrive on its own: the
 * exchange route still requires an explicit, revocable account link.
 */

export type HerculesIdentity = {
  /** `<issuer>|<subject>`, the same identifier Hercules apps store. */
  tokenIdentifier: string;
  issuer: string;
  subject: string;
  email: string | null;
  emailVerified: boolean;
  expiresAt: number;
};

export type HerculesVerifyConfig = {
  issuer: string;
  audience: string;
  fetchImpl?: typeof fetch;
  nowSeconds?: () => number;
  clockSkewSeconds?: number;
};

export type HerculesTokenErrorCode =
  | 'malformed'
  | 'unsupported_algorithm'
  | 'unknown_key'
  | 'bad_signature'
  | 'wrong_issuer'
  | 'wrong_audience'
  | 'expired'
  | 'not_yet_valid'
  | 'discovery_failed';

export class HerculesTokenError extends Error {
  readonly code: HerculesTokenErrorCode;

  constructor(code: HerculesTokenErrorCode, message: string) {
    super(message);
    this.name = 'HerculesTokenError';
    this.code = code;
  }
}

type Jwk = { kty: string; kid?: string; alg?: string; use?: string; n?: string; e?: string; crv?: string; x?: string; y?: string };

const ALGORITHMS = {
  RS256: { kty: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyParams: { name: 'RSASSA-PKCS1-v1_5' } },
  ES256: { kty: 'EC', importParams: { name: 'ECDSA', namedCurve: 'P-256' }, verifyParams: { name: 'ECDSA', hash: 'SHA-256' } },
} as const;
type Algorithm = keyof typeof ALGORITHMS;

const JWKS_TTL_MS = 10 * 60 * 1000;
const MAX_TOKEN_LENGTH = 16 * 1024;
const jwksCache = new Map<string, { keys: Jwk[]; fetchedAt: number }>();

export const normalizeIssuer = (issuer: string) => issuer.trim().replace(/\/+$/, '');

const decodeSegment = (segment: string): unknown => {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
  } catch {
    throw new HerculesTokenError('malformed', 'Token segment is not valid JSON.');
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const requireHttps = (raw: string, label: string): URL => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HerculesTokenError('discovery_failed', `${label} is not a valid URL.`);
  }
  if (url.protocol !== 'https:') throw new HerculesTokenError('discovery_failed', `${label} must use HTTPS.`);
  return url;
};

async function fetchJson(fetchImpl: typeof fetch, url: URL): Promise<unknown> {
  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new HerculesTokenError('discovery_failed', `Discovery request failed (${response.status}).`);
  return response.json();
}

async function loadKeys(issuer: string, fetchImpl: typeof fetch, force: boolean): Promise<Jwk[]> {
  const cached = jwksCache.get(issuer);
  if (!force && cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) return cached.keys;

  const issuerUrl = requireHttps(issuer, 'Issuer');
  const discovery = await fetchJson(fetchImpl, new URL(`${issuer}/.well-known/openid-configuration`));
  if (!isRecord(discovery) || typeof discovery.jwks_uri !== 'string') throw new HerculesTokenError('discovery_failed', 'Discovery document has no jwks_uri.');
  if (typeof discovery.issuer !== 'string' || normalizeIssuer(discovery.issuer) !== issuer) throw new HerculesTokenError('discovery_failed', 'Discovery issuer does not match.');
  const jwksUrl = requireHttps(discovery.jwks_uri, 'jwks_uri');
  if (jwksUrl.host !== issuerUrl.host) throw new HerculesTokenError('discovery_failed', 'jwks_uri is not on the issuer host.');

  const jwks = await fetchJson(fetchImpl, jwksUrl);
  if (!isRecord(jwks) || !Array.isArray(jwks.keys)) throw new HerculesTokenError('discovery_failed', 'JWKS has no keys.');
  const keys = jwks.keys.filter((k): k is Jwk => isRecord(k) && typeof k.kty === 'string');
  jwksCache.set(issuer, { keys, fetchedAt: Date.now() });
  return keys;
}

/** Test helper: clears cached keys between test cases. */
export const clearHerculesJwksCache = () => jwksCache.clear();

export async function verifyHerculesIdToken(token: string, config: HerculesVerifyConfig): Promise<HerculesIdentity> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const now = (config.nowSeconds ?? (() => Math.floor(Date.now() / 1000)))();
  const skew = config.clockSkewSeconds ?? 60;
  const issuer = normalizeIssuer(config.issuer);
  if (!issuer || !config.audience) throw new HerculesTokenError('discovery_failed', 'Hercules issuer and client id must be configured.');

  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) throw new HerculesTokenError('malformed', 'Token is missing or too long.');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) throw new HerculesTokenError('malformed', 'Token must have three segments.');
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeSegment(headerB64);
  const payload = decodeSegment(payloadB64);
  if (!isRecord(header) || !isRecord(payload)) throw new HerculesTokenError('malformed', 'Token header or payload is not an object.');

  const alg = header.alg;
  if (typeof alg !== 'string' || !(alg in ALGORITHMS)) throw new HerculesTokenError('unsupported_algorithm', 'Token algorithm is not accepted.');
  const spec = ALGORITHMS[alg as Algorithm];
  const kid = typeof header.kid === 'string' ? header.kid : null;

  // Claims are checked before any network call so junk tokens cost nothing.
  if (typeof payload.iss !== 'string' || normalizeIssuer(payload.iss) !== issuer) throw new HerculesTokenError('wrong_issuer', 'Token issuer is not trusted.');
  const aud = payload.aud;
  const audiences = typeof aud === 'string' ? [aud] : Array.isArray(aud) ? aud.filter((a): a is string => typeof a === 'string') : [];
  if (!audiences.includes(config.audience)) throw new HerculesTokenError('wrong_audience', 'Token was not issued for this application.');
  if (audiences.length > 1 && payload.azp !== config.audience) throw new HerculesTokenError('wrong_audience', 'Token authorised party does not match.');
  if (typeof payload.exp !== 'number' || payload.exp + skew <= now) throw new HerculesTokenError('expired', 'Token has expired.');
  if (typeof payload.nbf === 'number' && payload.nbf - skew > now) throw new HerculesTokenError('not_yet_valid', 'Token is not valid yet.');
  if (typeof payload.iat === 'number' && payload.iat - skew > now) throw new HerculesTokenError('not_yet_valid', 'Token was issued in the future.');
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) throw new HerculesTokenError('malformed', 'Token has no subject.');

  const pick = (keys: Jwk[]) =>
    keys.find((k) => k.kty === spec.kty && (kid === null || k.kid === kid) && (!k.alg || k.alg === alg) && (!k.use || k.use === 'sig'));
  let jwk = pick(await loadKeys(issuer, fetchImpl, false));
  // A rotated key: refresh once, never in a loop.
  if (!jwk) jwk = pick(await loadKeys(issuer, fetchImpl, true));
  if (!jwk) throw new HerculesTokenError('unknown_key', 'Signing key not found.');

  let valid = false;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk as JsonWebKey, spec.importParams, false, ['verify']);
    valid = await crypto.subtle.verify(
      spec.verifyParams,
      key,
      // Copy into a plain ArrayBuffer-backed view: TS 5.7+ rejects Buffer<ArrayBufferLike> as BufferSource.
      new Uint8Array(Buffer.from(signatureB64, 'base64url')),
      new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new HerculesTokenError('bad_signature', 'Token signature is invalid.');

  return {
    // The raw iss is kept so the identifier matches what Hercules stores.
    tokenIdentifier: `${payload.iss}|${payload.sub}`,
    issuer: payload.iss,
    subject: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null,
    emailVerified: payload.email_verified === true,
    expiresAt: payload.exp,
  };
}

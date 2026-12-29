import { beforeEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync, createSign, sign as edSign } from 'node:crypto';

import { clearHerculesJwksCache, verifyHerculesIdToken, HerculesTokenError } from '../lib/server/herculesIdToken';

const ISSUER = 'https://app-test.hercules-auth.com';
const AUDIENCE = 'client-test';
const NOW = 1_800_000_000;

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherRsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const rsaJwk = { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'rsa-1', alg: 'RS256', use: 'sig' };
const ecJwk = { ...ec.publicKey.export({ format: 'jwk' }), kid: 'ec-1', alg: 'ES256', use: 'sig' };

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const claims = (over: Record<string, unknown> = {}) => ({ iss: ISSUER, aud: AUDIENCE, sub: 'user-123', exp: NOW + 600, iat: NOW - 10, email: 'Driver@Example.com', email_verified: true, ...over });

function signRs(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid: 'rsa-1' }, key = rsa.privateKey) {
  const input = `${b64(header)}.${b64(payload)}`;
  const sig = createSign('RSA-SHA256').update(input).sign(key).toString('base64url');
  return `${input}.${sig}`;
}
function signEs(payload: Record<string, unknown>) {
  const input = `${b64({ alg: 'ES256', kid: 'ec-1' })}.${b64(payload)}`;
  const sig = edSign('sha256', Buffer.from(input), { key: ec.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${input}.${sig}`;
}

let calls: string[] = [];
const fetchImpl = (async (input: string | URL | Request) => {
  const url = String(input);
  calls.push(url);
  if (url === `${ISSUER}/.well-known/openid-configuration`) return new Response(JSON.stringify({ issuer: ISSUER, jwks_uri: `${ISSUER}/jwks` }));
  if (url === `${ISSUER}/jwks`) return new Response(JSON.stringify({ keys: [rsaJwk, ecJwk] }));
  return new Response('not found', { status: 404 });
}) as typeof fetch;

const verify = (token: string) => verifyHerculesIdToken(token, { issuer: ISSUER, audience: AUDIENCE, fetchImpl, nowSeconds: () => NOW });
const code = async (token: string) => {
  try {
    await verify(token);
    return 'ok';
  } catch (e) {
    return e instanceof HerculesTokenError ? e.code : 'other';
  }
};

describe('verifyHerculesIdToken', () => {
  beforeEach(() => {
    clearHerculesJwksCache();
    calls = [];
  });

  it('accepts a valid RS256 token and returns the Hercules tokenIdentifier', async () => {
    const id = await verify(signRs(claims()));
    expect(id).toMatchObject({ tokenIdentifier: `${ISSUER}|user-123`, email: 'driver@example.com', emailVerified: true });
  });

  it('accepts a valid ES256 token', async () => {
    expect((await verify(signEs(claims()))).subject).toBe('user-123');
  });

  it('rejects a token signed by a different key', async () => {
    expect(await code(signRs(claims(), undefined, otherRsa.privateKey))).toBe('bad_signature');
  });

  it('rejects a tampered payload', async () => {
    const [h, , s] = signRs(claims()).split('.');
    expect(await code(`${h}.${b64(claims({ sub: 'admin' }))}.${s}`)).toBe('bad_signature');
  });

  it('rejects alg none and HMAC algorithms', async () => {
    expect(await code(`${b64({ alg: 'none' })}.${b64(claims())}.x`)).toBe('unsupported_algorithm');
    expect(await code(`${b64({ alg: 'HS256', kid: 'rsa-1' })}.${b64(claims())}.x`)).toBe('unsupported_algorithm');
  });

  it('rejects the wrong issuer, audience and azp without fetching keys', async () => {
    expect(await code(signRs(claims({ iss: 'https://evil.example.com' })))).toBe('wrong_issuer');
    expect(await code(signRs(claims({ aud: 'other-app' })))).toBe('wrong_audience');
    expect(await code(signRs(claims({ aud: [AUDIENCE, 'other'], azp: 'other' })))).toBe('wrong_audience');
    expect(calls).toEqual([]);
  });

  it('enforces expiry and not-before with 60 seconds of skew', async () => {
    expect(await code(signRs(claims({ exp: NOW - 61 })))).toBe('expired');
    expect(await code(signRs(claims({ exp: NOW - 30 })))).toBe('ok');
    expect(await code(signRs(claims({ nbf: NOW + 120 })))).toBe('not_yet_valid');
  });

  it('rejects an unknown key id after one refresh only', async () => {
    expect(await code(signRs(claims(), { alg: 'RS256', kid: 'missing' }))).toBe('unknown_key');
    expect(calls.filter((u) => u.endsWith('/jwks'))).toHaveLength(2);
  });

  it('rejects malformed tokens', async () => {
    for (const t of ['', 'a.b', 'a.b.c.d', '!!.!!.!!', 'x'.repeat(20000)]) expect(await code(t)).toBe('malformed');
  });

  it('refuses a discovery document that points keys at another host', async () => {
    const evil = (async (input: string | URL | Request) => {
      if (String(input).endsWith('openid-configuration')) return new Response(JSON.stringify({ issuer: ISSUER, jwks_uri: 'https://evil.example.com/jwks' }));
      return new Response(JSON.stringify({ keys: [] }));
    }) as typeof fetch;
    await expect(verifyHerculesIdToken(signRs(claims()), { issuer: ISSUER, audience: AUDIENCE, fetchImpl: evil, nowSeconds: () => NOW })).rejects.toMatchObject({ code: 'discovery_failed' });
  });
});

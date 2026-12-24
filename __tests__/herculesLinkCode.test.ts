import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { generateLinkCode, hashLinkCode, normalizeLinkCode } from '../lib/server/herculesLinkCode';

type Row = Record<string, unknown>;
const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  getBearerToken: vi.fn(),
  getUser: vi.fn(),
  profile: null as Row | null,
  link: null as Row | null,
  claim: null as Row | null,
  claimFilters: [] as Array<[string, string, unknown]>,
  inserts: [] as Row[],
  updates: [] as Row[],
  conflict: false,
  upserts: [] as Row[],
}));

vi.mock('../lib/server/herculesBridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/server/herculesBridge')>();
  return { ...actual, verifyHerculesRequestToken: mocks.verify };
});

const table = (name: string) => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: name === 'profiles' ? mocks.profile : mocks.link, error: null }) }) }),
  insert: (row: Row) => { if (name === 'hercules_identity_links') { mocks.upserts.push(row); return { select: () => ({ maybeSingle: async () => ({ data: mocks.conflict ? null : row, error: mocks.conflict ? { code: '23505' } : null }) }) }; } mocks.inserts.push(row); return Promise.resolve({ error: null }); },
  upsert: async (row: Row) => { mocks.upserts.push(row); return { error: null }; },
  update: (row: Row) => {
    mocks.updates.push(row);
    type Q = { eq: (c: string, v: unknown) => Q; is: (c: string, v: unknown) => Q; gt: (c: string, v: unknown) => Q; select: () => Q; maybeSingle: () => Promise<{ data: Row | null; error: null }>; then: (r: (v: { error: null }) => void) => void };
    const q: Q = {
      eq: (c, v) => { mocks.claimFilters.push(['eq', c, v]); return q; },
      is: (c, v) => { mocks.claimFilters.push(['is', c, v]); return q; },
      gt: (c, v) => { mocks.claimFilters.push(['gt', c, v]); return q; },
      select: () => q,
      maybeSingle: async () => ({ data: mocks.claim, error: null }),
      then: (r) => r({ error: null }),
    };
    return q;
  },
});

vi.mock('../app/api/_lib/supabaseAdmin', () => ({
  getBearerToken: mocks.getBearerToken,
  isSupabaseAdminConfigured: true,
  supabaseValidator: { auth: { getUser: mocks.getUser } },
  supabaseAdmin: { from: (name: string) => table(name) },
}));

const IDENTITY = { tokenIdentifier: 'https://app.hercules-auth.com|sub-1', issuer: 'https://app.hercules-auth.com', subject: 'sub-1', email: 'h@example.com', emailVerified: true, expiresAt: 0 };
const post = (path: string, body: unknown) => new NextRequest(`https://xdrive.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

describe('link code format', () => {
  it('generates grouped codes that normalize and hash deterministically', () => {
    const code = generateLinkCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    const normalized = normalizeLinkCode(code.toLowerCase())!;
    expect(normalized).toBe(code.replace(/-/g, ''));
    expect(hashLinkCode(normalized)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLinkCode(normalized)).not.toContain(normalized);
  });
  it('rejects malformed codes', () => {
    for (const bad of [undefined, 12, '', 'ABCD-EFGH', 'ABCD-EFGH-IJK0', 'ABCD-EFGH-JKLM-N']) expect(normalizeLinkCode(bad)).toBeNull();
  });
});

describe('Hercules link code routes', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'true');
    vi.stubEnv('HERCULES_OIDC_ISSUER', 'https://app.hercules-auth.com');
    vi.stubEnv('HERCULES_OIDC_CLIENT_ID', 'client-1');
    for (const m of [mocks.verify, mocks.getBearerToken, mocks.getUser]) m.mockReset();
    Object.assign(mocks, { conflict: false, inserts: [], updates: [], upserts: [], claimFilters: [], link: null, profile: { role: 'carrier', status: 'active' }, claim: { user_id: 'user-1' } });
    mocks.verify.mockResolvedValue({ ok: true, identity: IDENTITY });
    mocks.getBearerToken.mockReturnValue('xd-token');
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  });

  const issue = async () => (await import('../app/api/auth/hercules/link-code/route')).POST(post('/api/auth/hercules/link-code', {}));
  const redeem = async (body: unknown) => (await import('../app/api/auth/hercules/link/redeem/route')).POST(post('/api/auth/hercules/link/redeem', body));

  it('issues a code only to an active, signed-in, non-owner XDrive user and stores only its hash', async () => {
    const res = await issue();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const { code } = (await res.json()) as { code: string };
    expect(mocks.updates[0]).toHaveProperty('consumed_at'); // earlier codes cancelled
    expect(mocks.inserts[0]).toMatchObject({ user_id: 'user-1', code_hash: hashLinkCode(normalizeLinkCode(code)!) });
    expect(JSON.stringify(mocks.inserts)).not.toContain(code.replace(/-/g, ''));
  });

  it('refuses to issue codes when disabled, unauthenticated, inactive or platform owner', async () => {
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'false');
    expect((await issue()).status).toBe(503);
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'true');
    mocks.getBearerToken.mockReturnValue(null);
    expect((await issue()).status).toBe(401);
    mocks.getBearerToken.mockReturnValue('xd-token');
    mocks.profile = { role: 'carrier', status: 'suspended' };
    expect((await issue()).status).toBe(403);
    mocks.profile = { role: 'owner', status: 'active' };
    expect((await issue()).status).toBe(403);
    expect(mocks.inserts).toHaveLength(0);
  });

  it('redeems a valid code: links the code owner, never a client-supplied user', async () => {
    const res = await redeem({ herculesIdToken: 'tok', code: 'abcd-efgh-jkmn', userId: 'attacker' });
    expect(res.status).toBe(200);
    expect(mocks.upserts[0]).toMatchObject({ token_identifier: IDENTITY.tokenIdentifier, user_id: 'user-1', revoked_at: null });
    // Claim is atomic: unconsumed and unexpired only.
    expect(mocks.claimFilters).toEqual(expect.arrayContaining([['eq', 'code_hash', hashLinkCode('ABCDEFGHJKMN')], ['is', 'consumed_at', null], ['gt', 'expires_at', expect.any(String)]]));
  });

  it('rejects concurrent identity insert conflict', async () => {
    mocks.conflict = true;
    expect((await redeem({ herculesIdToken: 'tok', code: 'ABCD-EFGH-JKMN' })).status).toBe(409);
  });

  it('rejects a used, expired or unknown code without linking', async () => {
    mocks.claim = null;
    const res = await redeem({ herculesIdToken: 'tok', code: 'ABCD-EFGH-JKMN' });
    expect(res.status).toBe(400);
    expect(mocks.upserts).toHaveLength(0);
  });

  it('verifies the Hercules token before consuming the code', async () => {
    mocks.verify.mockResolvedValue({ ok: false, status: 401, error: 'Invalid Hercules session.' });
    expect((await redeem({ herculesIdToken: 'bad', code: 'ABCD-EFGH-JKMN' })).status).toBe(401);
    expect(mocks.updates).toHaveLength(0);
    expect((await redeem({ herculesIdToken: 'tok', code: 'not-a-code' })).status).toBe(400);
    expect(mocks.updates).toHaveLength(0);
  });

  it('re-checks the account at redeem time and protects existing links', async () => {
    mocks.profile = { role: 'owner', status: 'active' };
    expect((await redeem({ herculesIdToken: 'tok', code: 'ABCD-EFGH-JKMN' })).status).toBe(403);
    mocks.profile = { role: 'carrier', status: 'active' };
    mocks.link = { user_id: 'someone-else', revoked_at: null };
    expect((await redeem({ herculesIdToken: 'tok', code: 'ABCD-EFGH-JKMN' })).status).toBe(409);
    expect(mocks.upserts).toHaveLength(0);
  });

  it('is disabled unless the bridge flag is exactly true', async () => {
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'TRUE ');
    expect((await redeem({ herculesIdToken: 'tok', code: 'ABCD-EFGH-JKMN' })).status).toBe(503);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
});

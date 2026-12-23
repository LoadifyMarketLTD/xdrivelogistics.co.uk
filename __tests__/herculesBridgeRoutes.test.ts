import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  getBearerToken: vi.fn(),
  getUser: vi.fn(),
  getUserById: vi.fn(),
  generateLink: vi.fn(),
  verifyOtp: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
  link: null as Record<string, unknown> | null,
  profile: null as Record<string, unknown> | null,
  conflict: false,
  upserts: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
}));

vi.mock('../lib/server/herculesBridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/server/herculesBridge')>();
  return { ...actual, verifyHerculesRequestToken: mocks.verify };
});

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { verifyOtp: mocks.verifyOtp } }) }));

const table = (name: string) => ({
  select: () => ({
    eq: () => ({
      maybeSingle: async () => ({ data: name === 'profiles' ? mocks.profile : mocks.link, error: null }),
    }),
  }),
  insert: (row: Record<string, unknown>) => {
    mocks.upserts.push(row);
    return { select: () => ({ maybeSingle: async () => ({ data: mocks.conflict ? null : row, error: mocks.conflict ? { code: '23505' } : null }) }) };
  },
  update: (row: Record<string, unknown>) => {
    mocks.updates.push(row);
    type UpdateQuery = { eq: () => UpdateQuery; is: () => Promise<{ error: null }>; then: (r: (v: { error: null }) => void) => void };
    const q: UpdateQuery = { eq: () => q, is: async () => ({ error: null }), then: (r) => r({ error: null }) };
    return q;
  },
});

vi.mock('../app/api/_lib/supabaseAdmin', () => ({
  getBearerToken: mocks.getBearerToken,
  isSupabaseAdminConfigured: true,
  supabaseValidator: { auth: { getUser: mocks.getUser } },
  supabaseAdmin: {
    from: (name: string) => table(name),
    rpc: mocks.rpc,
    auth: { admin: { getUserById: mocks.getUserById, generateLink: mocks.generateLink, signOut: mocks.signOut } },
  },
}));

const SESSION_ID = '11111111-2222-4333-8444-555555555555';
const ACCESS_TOKEN = 'header.' + Buffer.from(JSON.stringify({ session_id: SESSION_ID })).toString('base64url') + '.signature';
const IDENTITY = { tokenIdentifier: 'https://app.hercules-auth.com|sub-1', issuer: 'https://app.hercules-auth.com', subject: 'sub-1', email: 'd@example.com', emailVerified: true, expiresAt: 0 };
const req = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`https://xdrive.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });

describe('Hercules bridge routes', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'true');
    vi.stubEnv('HERCULES_OIDC_ISSUER', 'https://app.hercules-auth.com');
    vi.stubEnv('HERCULES_OIDC_CLIENT_ID', 'client-1');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    for (const m of [mocks.verify, mocks.getBearerToken, mocks.getUser, mocks.getUserById, mocks.generateLink, mocks.verifyOtp]) m.mockReset();
    mocks.rpc.mockReset().mockResolvedValue({ error: null });
    mocks.signOut.mockReset().mockResolvedValue({ error: null });
    mocks.conflict = false;
    mocks.upserts = [];
    mocks.updates = [];
    mocks.link = { user_id: 'user-1', revoked_at: null };
    mocks.profile = { role: 'carrier', status: 'active' };
    mocks.verify.mockResolvedValue({ ok: true, identity: IDENTITY });
    mocks.getUserById.mockResolvedValue({ data: { user: { email: 'd@example.com' } }, error: null });
    mocks.generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'hash' } }, error: null });
    mocks.verifyOtp.mockResolvedValue({ data: { session: { access_token: ACCESS_TOKEN, refresh_token: 'rt', expires_at: 123 }, user: { id: 'user-1' } }, error: null });
  });

  const exchange = async (body: unknown = { herculesIdToken: 'tok' }) => {
    const { POST } = await import('../app/api/auth/hercules/exchange/route');
    return POST(req('/api/auth/hercules/exchange', body));
  };

  it('is disabled unless HERCULES_BRIDGE_ENABLED is exactly true', async () => {
    vi.stubEnv('HERCULES_BRIDGE_ENABLED', 'yes');
    expect((await exchange()).status).toBe(503);
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it('issues a session only for a linked, active, non-owner account', async () => {
    const res = await exchange();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(await res.json()).toEqual({ accessToken: ACCESS_TOKEN, refreshToken: 'rt', expiresAt: 123, userId: 'user-1' });
    expect(mocks.generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'd@example.com' });
  });

  it('registers only the newly issued session for the linked user', async () => {
    expect((await exchange()).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('register_hercules_bridge_session', {
      p_session_id: SESSION_ID, p_token_identifier: IDENTITY.tokenIdentifier, p_user_id: 'user-1',
    });
  });

  it('fails closed and revokes only the new session if registration fails', async () => {
    mocks.rpc.mockResolvedValue({ error: { message: 'link revoked' } });
    const res = await exchange();
    expect(res.status).toBe(503);
    expect(await res.json()).not.toHaveProperty('accessToken');
    expect(mocks.signOut).toHaveBeenCalledWith(ACCESS_TOKEN, 'local');
  });

  it('revokes only the authenticated callers bridge sessions', async () => {
    mocks.getBearerToken.mockReturnValue('xd');
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    const { DELETE } = await import('../app/api/auth/hercules/link/route');
    const res = await DELETE(new NextRequest('https://xdrive.test/api/auth/hercules/link', { method: 'DELETE' }));
    expect(res.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('revoke_hercules_bridge_sessions', { p_user_id: 'user-1' });
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it('never returns the one-time hashed token', async () => {
    const text = JSON.stringify(await (await exchange()).json());
    expect(text).not.toContain('hash');
  });

  it('refuses an invalid Hercules token', async () => {
    mocks.verify.mockResolvedValue({ ok: false, status: 401, error: 'Invalid Hercules session.' });
    expect((await exchange()).status).toBe(401);
    expect(mocks.generateLink).not.toHaveBeenCalled();
  });

  it('refuses an unlinked or revoked identity (no email auto-linking)', async () => {
    mocks.link = null;
    const res = await exchange();
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('NOT_LINKED');
    mocks.link = { user_id: 'user-1', revoked_at: '2026-12-01T00:00:00Z' };
    expect((await exchange()).status).toBe(403);
    expect(mocks.generateLink).not.toHaveBeenCalled();
  });

  it('refuses platform owner (Super Admin) and inactive accounts', async () => {
    mocks.profile = { role: 'owner', status: 'active' };
    expect((await exchange()).status).toBe(403);
    mocks.profile = { role: 'carrier', status: 'suspended' };
    expect((await exchange()).status).toBe(403);
    expect(mocks.generateLink).not.toHaveBeenCalled();
  });

  it('refuses a session issued for a different user than the link', async () => {
    mocks.verifyOtp.mockResolvedValue({ data: { session: { access_token: 'at' }, user: { id: 'someone-else' } }, error: null });
    expect((await exchange()).status).toBe(503);
  });

  it('rejects a missing body', async () => {
    expect((await exchange({})).status).toBe(400);
  });

  describe('link', () => {
    const link = async (headers: Record<string, string> = { authorization: 'Bearer xd' }) => {
      const { POST } = await import('../app/api/auth/hercules/link/route');
      return POST(req('/api/auth/hercules/link', { herculesIdToken: 'tok' }, headers));
    };

    beforeEach(() => {
      mocks.getBearerToken.mockReturnValue('xd');
      mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
      mocks.link = null;
    });

    it('requires the caller\'s own XDrive session', async () => {
      mocks.getBearerToken.mockReturnValue(null);
      expect((await link({})).status).toBe(401);
      expect(mocks.upserts).toEqual([]);
    });

    it('links the verified Hercules identity to the caller only', async () => {
      expect((await link()).status).toBe(200);
      expect(mocks.upserts[0]).toMatchObject({ token_identifier: IDENTITY.tokenIdentifier, user_id: 'user-1', revoked_at: null });
    });

    it('rejects a concurrent insert conflict', async () => {
      mocks.conflict = true;
      expect((await link()).status).toBe(409);
    });

    it('will not move an identity already linked to another account', async () => {
      mocks.link = { user_id: 'user-2', revoked_at: null };
      expect((await link()).status).toBe(409);
      expect(mocks.upserts).toEqual([]);
    });

    it('refuses to link a platform owner account', async () => {
      mocks.profile = { role: 'owner', status: 'active' };
      expect((await link()).status).toBe(403);
      expect(mocks.upserts).toEqual([]);
    });
  });
});

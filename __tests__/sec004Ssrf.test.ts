import { describe, it, expect, vi } from 'vitest';
import { loadInvoicePdfContext } from '../lib/server/invoicePdfContext';
import { getOrRefreshTrafficEta } from '../lib/tracking/trafficEta';
import type { SupabaseClient } from '@supabase/supabase-js';
describe('SEC-004 SSRF', () => {
  it('rejects an untrusted logo origin without network or storage access', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://trusted.example');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const storage = vi.fn();
    const db = { from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'companies' ? { logo_url: 'https://untrusted.example/logo.png' } : null }) }) }) }), storage: { from: storage } } as unknown as SupabaseClient;
    try {
      const result = await loadInvoicePdfContext({ supabase: db, companyId: 'company', jobId: null });
      expect(result.logoBytes).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(storage).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); vi.unstubAllEnvs(); }
  });
  it.each([NaN, Infinity, 91, -91])('rejects invalid latitude %s before any database or network access', async (lat) => {
    vi.stubEnv('MAPBOX_ACCESS_TOKEN', 'test');
    const from = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(await getOrRefreshTrafficEta({ admin: { from } as unknown as SupabaseClient, jobId: 'job', originLat: lat, originLng: 0, deliveryPostcode: 'BB1 1AA', plannedDeliveryAt: null })).toBeNull();
      expect(from).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); vi.unstubAllEnvs(); }
  });
});

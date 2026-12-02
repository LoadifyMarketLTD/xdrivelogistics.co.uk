import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), rpc: vi.fn(), tables: {} as Record<string, Array<Record<string, unknown>>>, fail: '' }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/fleet/compliance/route';
type Row = Record<string, unknown>;
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  private sorting: Array<{ column: string; ascending: boolean }> = [];
  constructor(private table: string) {}
  select() { return this; }
  in(column: string, values: unknown[]) { this.predicates.push(row => values.includes(row[column])); return this; }
  order(column: string, options: { ascending: boolean }) { this.sorting.push({ column, ...options }); return this; }
  range(from: number, to: number) {
    const rows = (mocks.tables[this.table] ?? []).filter(row => this.predicates.every(predicate => predicate(row))).sort((a, b) => {
      for (const order of this.sorting) { const delta = String(a[order.column] ?? '').localeCompare(String(b[order.column] ?? '')); if (delta) return order.ascending ? delta : -delta; } return 0;
    });
    return Promise.resolve({ data: rows.slice(from, to + 1), count: rows.length, error: mocks.fail === this.table ? { message: 'Unavailable' } : null });
  }
}
const request = (query = '') => GET(new NextRequest(`https://example.test/api/super-admin/fleet/compliance${query}`));
beforeEach(() => { mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' }); mocks.from.mockReset(); mocks.from.mockImplementation(table => new Query(table)); mocks.rpc.mockReset(); mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Controlled unavailable evaluator' } }); mocks.fail = ''; mocks.tables = {
  drivers: [{ id: 'd1', user_id: 'u1', company_id: 'c1', driver_type: 'owner_driver', display_name: 'Driver', created_at: '2026-12-01' }],
  companies: [{ id: 'c1', name: 'Company' }],
}; });
describe('Fleet resource compliance registry', () => {
  it('reads all 1003 evidence records in bounded windows without presenting a capped total', async () => {
    mocks.tables.driver_documents = Array.from({ length: 1003 }, (_, index) => ({ id: `evidence-${String(index).padStart(4, '0')}`, driver_id: 'd1', status: 'approved', file_path: 'controlled' }));
    const body = await (await request()).json();
    expect(body.rows[0].evidence.total).toBe(1003); expect(body.rows[0].evidence.verifiedCurrent).toBe(1003);
  });
  it('limits backend checks to the current resource page and four concurrent drivers', async () => {
    mocks.tables.drivers = Array.from({ length: 53 }, (_, index) => ({ id: `d-${String(index).padStart(3, '0')}`, company_id: 'c1', created_at: '2026-01-01' }));
    let inFlight = 0; let peak = 0;
    mocks.rpc.mockImplementation(async () => {
      inFlight++; peak = Math.max(peak, inFlight);
      await new Promise(resolve => setTimeout(resolve, 5)); inFlight--;
      return { data: [{ eligible: false, vehicle_id: null, blockers: ['driver_onboarding_not_approved'] }], error: null };
    });
    const body = await (await request('?page=2&limit=5')).json();
    expect(body.pagination.total).toBe(53); expect(body.rows).toHaveLength(5);
    expect(mocks.rpc).toHaveBeenCalledTimes(5); expect(peak).toBeLessThanOrEqual(4);
    expect(mocks.rpc.mock.calls.map(call => call[1].p_driver_id).sort()).toEqual(body.rows.map((row: { id: string }) => row.id).sort());
  });
  it('exposes backend eligibility separately from evidence and full compliance', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ eligible: true, vehicle_id: 'assigned', blockers: [] }], error: null });
    const body = await (await request()).json();
    expect(body.rows[0].evidence.total).toBe(0);
    expect(body.rows[0].assessment).toBe('not_assessed');
    expect(body.rows[0].driver_assessment.operationalEligibility.state).toBe('eligible');
    expect(body.rows[0].driver_assessment.personalRequirements.state).toBe('no_matching_dossier');
    expect(mocks.rpc).toHaveBeenCalledWith('driver_operational_eligibility', { p_driver_id: 'd1' });
  });
  it('includes resources with no evidence without declaring them compliant', async () => {
    const response = await request(); const body = await response.json(); expect(response.status).toBe(200); expect(body.pagination.total).toBe(1);
    expect(body.rows[0].evidence.total).toBe(0); expect(body.rows[0].assessment).toBe('not_assessed'); expect(mocks.from).not.toHaveBeenCalledWith('company_documents');
  });
  it('uses only the latest dossier matching the driver company and account type', async () => {
    mocks.tables.onboarding_applications = [
      { id: 'good', user_id: 'u1', company_id: 'c1', account_type: 'owner_driver', created_at: '2026-01-01' },
      { id: 'wrong-company', user_id: 'u1', company_id: 'c2', account_type: 'owner_driver', created_at: '2026-12-01' },
      { id: 'wrong-type', user_id: 'u1', company_id: 'c1', account_type: 'individual_driver', created_at: '2026-12-01' },
    ];
    mocks.tables.driver_identity_documents = ['good', 'wrong-company', 'wrong-type'].map(id => ({ id, onboarding_application_id: id, verification_status: 'verified', file_path: 'controlled' }));
    const body = await (await request()).json(); expect(body.rows[0].identity_evidence).toBe(1); expect(body.rows[0].evidence.verifiedCurrent).toBe(1); expect(body.rows[0].assessment).toBe('not_assessed');
  });
  it('preserves duplicate plates in separate company vehicle records', async () => {
    mocks.tables.vehicles = [{ id: 'v1', company_id: 'c1', reg_plate: 'same', created_at: '2026-01-01' }, { id: 'v2', company_id: 'c2', registration: 'SAME', created_at: '2026-01-01' }];
    const body = await (await request('?resource=vehicle&limit=1&page=2')).json(); expect(body.pagination.total).toBe(2); expect(body.rows).toHaveLength(1); expect(body.rows[0].id).toBe('v1'); expect(body.rows[0].name).toBe('SAME');
  });
  it('fails closed when an evidence source is unavailable', async () => { mocks.fail = 'driver_documents'; const response = await request(); expect(response.status).toBe(500); expect(await response.json()).not.toHaveProperty('rows'); });
  it('rejects invalid paging before reading data', async () => { expect((await request('?page=1.5')).status).toBe(400); expect(mocks.from).not.toHaveBeenCalled(); });
  it('requires active owner authority before reading resources', async () => { mocks.owner.mockResolvedValue(null); expect((await request()).status).toBe(403); expect(mocks.from).not.toHaveBeenCalled(); });
});
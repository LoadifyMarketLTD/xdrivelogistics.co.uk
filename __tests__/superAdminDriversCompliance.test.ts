import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), rpc: vi.fn(), tables: {} as Record<string, Array<Record<string, unknown>>>, fail: '', missingCount: false, truncate: '' }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/users/route';
type Row = Record<string, unknown>;
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  private sorting: Array<{ column: string; ascending: boolean }> = [];
  constructor(private table: string) {}
  select() { return this; }
  eq(column: string, value: unknown) { this.predicates.push(row => row[column] === value); return this; }
  in(column: string, values: unknown[]) { this.predicates.push(row => values.includes(row[column])); return this; }
  or(filters: string) { const conditions = filters.split(',').map(filter => { const [column, , pattern] = filter.split('.'); const regex = new RegExp(`^${pattern.replace(/%/g, '.*')}$`, 'i'); return (row: Row) => regex.test(String(row[column] ?? '')); }); this.predicates.push(row => conditions.some(condition => condition(row))); return this; }
  order(column: string, options: { ascending: boolean }) { this.sorting.push({ column, ...options }); return this; }
  execute(from: number, to: number) {
    const rows = (mocks.tables[this.table] ?? []).filter(row => this.predicates.every(predicate => predicate(row))).sort((a, b) => {
      for (const order of this.sorting) { const delta = String(a[order.column] ?? '').localeCompare(String(b[order.column] ?? '')); if (delta) return order.ascending ? delta : -delta; } return 0;
    });
    const data = rows.slice(from, to + 1); if (mocks.truncate === this.table) data.pop();
    return { data, count: mocks.missingCount && this.table === 'drivers' ? null : rows.length, error: mocks.fail === this.table ? { message: 'Controlled unavailable source' } : null };
  }
  range(from: number, to: number) { return Promise.resolve(this.execute(from, to)); }
  then(resolve: (value: ReturnType<Query['execute']>) => unknown) { return Promise.resolve(this.execute(0, Infinity)).then(resolve); }
}

const request = (query = '') => GET(new NextRequest(`https://example.test/api/super-admin/users?role=driver${query}`));
beforeEach(() => { mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' }); mocks.from.mockReset(); mocks.from.mockImplementation(table => new Query(table)); mocks.rpc.mockReset(); mocks.rpc.mockImplementation(async (name: string, parameters: Record<string, string>) => ({ error: null, data: name === 'get_missing_onboarding_documents' ? [] : [{ eligible: parameters.p_driver_id === 'd1', vehicle_id: parameters.p_driver_id === 'd1' ? 'v1' : null, blockers: parameters.p_driver_id === 'd1' ? [] : ['driver_app_access_disabled'] }] })); mocks.fail = ''; mocks.truncate = ''; mocks.missingCount = false; mocks.tables = {
  drivers: [{ id: 'd1', user_id: 'u1', company_id: 'c1', driver_type: 'owner_driver', display_name: 'Owner Driver', email: 'owner@example.test', status: 'active', app_access: true, created_at: '2026-01-01' }, { id: 'd2', user_id: 'u2', company_id: 'c1', driver_type: 'company_driver', display_name: 'Company Driver', email: 'driver@example.test', status: 'active', app_access: false, created_at: '2026-01-01' }, { id: 'd3', user_id: 'u3', company_id: 'c2', driver_type: 'owner_driver', display_name: 'Other Driver', status: 'active', app_access: null, created_at: '2026-01-01' }],
  companies: [{ id: 'c1', name: 'Company One' }, { id: 'c2', name: 'Company Two' }],
  vehicles: [{ id: 'v1', assigned_driver_id: 'd1', company_id: 'c1', reg_plate: 'EXAMPLE' }, { id: 'v2', assigned_driver_id: 'd2', company_id: 'c2', reg_plate: 'OTHER' }],
  onboarding_applications: [{ id: 'a1', user_id: 'u1', company_id: 'c1', account_type: 'owner_driver', created_at: '2026-01-01' }, { id: 'wrong-company', user_id: 'u1', company_id: 'c2', account_type: 'owner_driver', created_at: '2026-12-01' }],
  driver_identity_documents: [{ id: 'i1', onboarding_application_id: 'a1', verification_status: 'verified', file_path: 'controlled', expiry_date: '2099-01-01' }, { id: 'i2', onboarding_application_id: 'wrong-company', verification_status: 'verified', file_path: 'controlled', expiry_date: '2099-01-01' }],
}; });
describe('Administrative Drivers compliance integration', () => {
  it('preserves the existing lightweight endpoint without opting into backend fanout', async () => {
    const body = await (await request()).json(); expect(body.rows).toHaveLength(3); expect(body.rows[0]).not.toHaveProperty('compliance'); expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.from).not.toHaveBeenCalledWith('driver_documents');
  });
  it('shares matching-dossier canonical evidence and explicit backend eligibility with Fleet Compliance', async () => {
    const response = await request('&includeCompliance=1'); const body = await response.json(); expect(response.status).toBe(200);
    const row = body.rows.find((item: { id: string }) => item.id === 'd1'); expect(row.company).toBe('Company One'); expect(row.compliance.identity_evidence).toBe(1); expect(row.compliance.evidence.verifiedCurrent).toBe(1); expect(row.compliance.driver_assessment.operationalEligibility.state).toBe('eligible'); expect(row.compliance.assessment).toBe('not_assessed'); expect(row.assigned_vehicles[0].id).toBe('v1');
  });
  it('filters canonical driver type before paging and keeps account/app/assignment facts separate', async () => {
    const body = await (await request('&includeCompliance=1&driverType=company_driver')).json(); expect(body.pagination.total).toBe(1); expect(body.rows).toHaveLength(1); const row = body.rows[0]; expect(row.id).toBe('d2'); expect(row.status).toBe('active'); expect(row.app_access).toBe(false); expect(row.driver_type).toBe('company_driver'); expect(row.assigned_vehicles[0].company_mismatch).toBe(true); expect(row.compliance.driver_assessment.operationalEligibility.state).toBe('blocked'); expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it('rejects excessive compliance pages, fractional paging and invalid driver types before reads', async () => { expect((await request('&includeCompliance=1&limit=51')).status).toBe(400); expect((await request('&includeCompliance=1&page=1.5')).status).toBe(400); expect((await request('&driverType=platform_owner')).status).toBe(400); expect(mocks.from).not.toHaveBeenCalled(); });
  it('fails closed when evidence or the primary driver page is incomplete', async () => { mocks.fail = 'driver_documents'; const response = await request('&includeCompliance=1'); expect(response.status).toBe(500); expect(await response.json()).not.toHaveProperty('rows'); mocks.fail = ''; mocks.truncate = 'drivers'; expect((await request('&includeCompliance=1')).status).toBe(500); });
  it('keeps owner authorization ahead of all reads and backend checks', async () => { mocks.owner.mockResolvedValue(null); expect((await request('&includeCompliance=1')).status).toBe(403); expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled(); });
});
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), tables: {} as Record<string, Array<Record<string, unknown>>>, fail: '', missingCount: false, truncate: '' }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from } }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/governance/route';
import { vehicleRegistrationSearch } from '../app/api/super-admin/governance/vehicleSearch';
type Row = Record<string, unknown>;
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  private sorting: Array<{ column: string; ascending: boolean }> = [];
  constructor(private table: string) {}
  select() { return this; }
  in(column: string, values: unknown[]) { this.predicates.push(row => values.includes(row[column])); return this; }
  or(filters: string) { const conditions = filters.split(',').map(filter => { const [column, , pattern] = filter.split('.'); const regex = new RegExp(`^${pattern.replace(/%/g, '.*')}$`, 'i'); return (row: Row) => regex.test(String(row[column] ?? '')); }); this.predicates.push(row => conditions.some(condition => condition(row))); return this; }
  order(column: string, options: { ascending: boolean }) { this.sorting.push({ column, ...options }); return this; }
  execute(from: number, to: number) {
    const rows = (mocks.tables[this.table] ?? []).filter(row => this.predicates.every(predicate => predicate(row))).sort((a, b) => {
      for (const order of this.sorting) { const delta = String(a[order.column] ?? '').localeCompare(String(b[order.column] ?? '')); if (delta) return order.ascending ? delta : -delta; } return 0;
    });
    const data = rows.slice(from, to + 1); if (mocks.truncate === this.table) data.pop();
    return { data, count: mocks.missingCount && this.table === 'vehicles' ? null : rows.length, error: mocks.fail === this.table ? { message: 'Controlled unavailable source' } : null };
  }
  range(from: number, to: number) { return Promise.resolve(this.execute(from, to)); }
  then(resolve: (value: ReturnType<Query['execute']>) => unknown) { return Promise.resolve(this.execute(0, Infinity)).then(resolve); }
}
const request = (query = '') => GET(new NextRequest(`https://example.test/api/super-admin/governance?section=vehicles${query}`));
beforeEach(() => { mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' }); mocks.from.mockReset(); mocks.from.mockImplementation(table => new Query(table)); mocks.fail = ''; mocks.truncate = ''; mocks.missingCount = false; mocks.tables = {
  vehicles: [{ id: 'v1', registration: 'KN71FDY', company_id: 'c1', assigned_driver_id: 'd1', status: 'active', is_available: false, created_at: '2026-01-01' }, { id: 'v2', reg_plate: 'KN71 FDY', company_id: 'c2', status: 'active', created_at: '2026-01-01' }, { id: 'v3', reg: 'OTHER', company_id: 'c1', created_at: '2026-01-01' }],
  companies: [{ id: 'c1', name: 'Company One' }, { id: 'c2', name: 'Company Two' }], drivers: [{ id: 'd1', company_id: 'c2', display_name: ' ', full_name: 'Assigned Driver', status: 'active' }],
}; });
describe('Vehicle Registry authoritative resource page', () => {
  it('preserves duplicate registrations and flags cross-company assignments without changing them', async () => {
    const response = await request(); const body = await response.json(); expect(response.status).toBe(200); expect(body.pagination.total).toBe(3);
    const row = body.rows.find((value: { id: string }) => value.id === 'v1'); expect(row.company_name).toBe('Company One'); expect(row.assigned_driver_name).toBe('Assigned Driver'); expect(row.assigned_driver_company_mismatch).toBe(true); expect(row.assigned_driver_id).toBe('d1'); expect(row.status).toBe('active'); expect(row.is_available).toBe(false); expect(row.full_compliance_assessed).toBe(false);
    expect(body.rows.filter((value: { registration_label: string }) => value.registration_label.replace(/ /g, '') === 'KN71FDY')).toHaveLength(2);
  });
  it('searches canonical and alternative registration formats before exact-count pagination', async () => {
    const body = await (await request('&search=kn71%20fdy&limit=1&page=2')).json(); expect(body.pagination.total).toBe(2); expect(body.rows).toHaveLength(1); expect(body.rows[0].id).toBe('v1');
    expect(vehicleRegistrationSearch('KN71-FDY')).toBe(vehicleRegistrationSearch('kn71 fdy'));
  });
  it('reads 1003 related evidence records completely without declaring the vehicle fully compliant', async () => {
    mocks.tables.vehicle_documents = Array.from({ length: 1003 }, (_, index) => ({ id: `doc-${String(index).padStart(4, '0')}`, vehicle_id: 'v1', status: 'approved', file_path: 'controlled', expiry_date: index === 0 ? '2020-01-01' : '2099-01-01' }));
    const body = await (await request()).json(); const row = body.rows.find((value: { id: string }) => value.id === 'v1'); expect(row.compliance_evidence.total).toBe(1003); expect(row.compliance_evidence.expired).toBe(1); expect(row.compliance_evidence.verifiedCurrent).toBe(1002); expect(row.full_compliance_assessed).toBe(false);
  });
  it('fails closed on missing exact counts and silently truncated resource pages', async () => { mocks.missingCount = true; expect((await request()).status).toBe(500); mocks.missingCount = false; mocks.truncate = 'vehicles'; expect((await request()).status).toBe(500); });
  it('does not return a partial register when vehicle evidence fails', async () => { mocks.fail = 'vehicle_documents'; const response = await request(); expect(response.status).toBe(500); expect(await response.json()).not.toHaveProperty('rows'); });
  it('rejects unsafe search predicates and fractional pagination before reading data', async () => { expect((await request('&search=x%2Cstatus.eq.active')).status).toBe(400); expect((await request('&page=1.5')).status).toBe(400); expect(mocks.from).not.toHaveBeenCalled(); });
  it('requires owner authority before all data reads', async () => { mocks.owner.mockResolvedValue(null); expect((await request()).status).toBe(403); expect(mocks.from).not.toHaveBeenCalled(); });
});
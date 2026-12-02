import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), documents: [] as Array<Record<string, unknown>>, failedTable: '' }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from } }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/operations-cockpit/route';
type Row = Record<string, unknown>;
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  private head = false;
  private maximum = Infinity;
  constructor(private table: string, private records: Row[]) {}
  select(_fields: string, options?: { head?: boolean }) { this.head = options?.head === true; return this; }
  order() { return this; }
  limit(count: number) { this.maximum = count; return this; }
  eq(column: string, value: unknown) { this.predicates.push(row => row[column] === value); return this; }
  in(column: string, values: unknown[]) { this.predicates.push(row => values.includes(row[column])); return this; }
  gte(column: string, value: string) { this.predicates.push(row => String(row[column] ?? '') >= value); return this; }
  gt(column: string, value: string) { this.predicates.push(row => String(row[column] ?? '') > value); return this; }
  then(resolve: (value: { data: Row[] | null; count: number; error: { message: string } | null }) => unknown) {
    const filtered = this.records.filter(row => this.predicates.every(predicate => predicate(row)));
    return Promise.resolve({ data: this.head ? null : filtered.slice(0, this.maximum), count: filtered.length, error: mocks.failedTable === this.table ? { message: 'Controlled unavailable source' } : null }).then(resolve);
  }
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' }); mocks.from.mockReset(); mocks.documents = []; mocks.failedTable = '';
  mocks.from.mockImplementation((table: string) => new Query(table, table === 'vehicles' ? [{ id: 'vehicle-1', company_id: 'company-1', status: 'active', registration: 'EXAMPLE' }] : table === 'companies' ? [{ id: 'company-1', name: 'Example Company' }] : table === 'vehicle_documents' ? mocks.documents : []));
});
afterEach(() => { vi.useRealTimers(); });
describe('Operational cockpit readiness authority', () => {
  it('never infers full readiness from an active vehicle with no document evidence', async () => {
    const response = await GET(new NextRequest('https://example.test/api/super-admin/operations-cockpit'));
    const body = await response.json(); expect(response.status).toBe(200);
    expect(body.kpis.fleetHealth).toBeNull();
    expect(body.fleet[0].operationally_healthy).toBeNull();
    expect(body.fleet[0].compliance_blocked).toBe(false);
    expect(body.fleet[0].readiness_assessed).toBe(false);
    expect(body.capabilities.fleetOperationalReadiness).toBe(false);
  });
  it('does not equate approved submitted evidence with all applicable requirements being met', async () => {
    mocks.documents = [{ vehicle_id: 'vehicle-1', status: 'approved', expiry_date: '2027-12-01' }];
    const body = await (await GET(new NextRequest('https://example.test/api/super-admin/operations-cockpit'))).json();
    expect(body.kpis.fleetHealth).toBeNull(); expect(body.fleet[0].operationally_healthy).toBeNull();
  });
  it('retains adverse-document evidence without inventing a mechanical or full eligibility verdict', async () => {
    mocks.documents = [{ vehicle_id: 'vehicle-1', status: 'rejected', expiry_date: '2027-12-01' }];
    const body = await (await GET(new NextRequest('https://example.test/api/super-admin/operations-cockpit'))).json();
    expect(body.fleet[0].compliance_blocked).toBe(true);
    expect(body.fleet[0].operationally_healthy).toBeNull(); expect(body.kpis.fleetHealth).toBeNull();
  });
  it('fails closed instead of emitting a partial healthy snapshot on source failure', async () => {
    mocks.failedTable = 'vehicle_documents';
    const response = await GET(new NextRequest('https://example.test/api/super-admin/operations-cockpit'));
    expect(response.status).toBe(500); expect(await response.json()).not.toHaveProperty('fleet');
  });
  it('rejects requests before reading operational data without owner authority', async () => {
    mocks.owner.mockResolvedValue(null);
    const response = await GET(new NextRequest('https://example.test/api/super-admin/operations-cockpit'));
    expect(response.status).toBe(403); expect(mocks.from).not.toHaveBeenCalled();
  });
});
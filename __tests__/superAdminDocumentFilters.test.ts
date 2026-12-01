import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { applyDocumentFilters, parseDocumentFilters } from '../app/api/super-admin/compliance/documents/documentFilters';
const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), queries: [] as string[] }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from } }));
vi.mock('../app/api/_lib/platformFlags', () => ({ getGlobalSettingNumber: async () => 30, getFeatureFlag: vi.fn() }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/compliance/documents/route';
type Row = Record<string, unknown>;
const document = (id: string, type: string, extra: Row = {}): Row => ({ id, doc_type: type, created_at: '2026-12-01T10:00:00Z', status: 'approved', expiry_date: '2027-12-01', issued_date: null, file_path: null, ...extra });
const tables: Record<string, Row[]> = {
  driver_documents: [...Array.from({ length: 1307 }, (_, index) => document(`driver-doc-${String(index).padStart(5, '0')}`, 'driving_licence', { driver_id: 'driver-1' })), document('driver-legacy-insurance', 'insurance', { driver_id: 'driver-1' })],
  vehicle_documents: [document('vehicle-insurance', 'insurance', { vehicle_id: 'vehicle-1' }), document('vehicle-mot', 'mot', { vehicle_id: 'vehicle-1' }), document('vehicle-git', 'goods_in_transit', { vehicle_id: 'vehicle-1' })],
  company_documents: [document('company-liability', 'public_liability', { company_id: 'company-1' })],
  driver_identity_documents: [document('identity-approved', 'passport', { verification_status: 'verified', onboarding_application_id: 'application-1' }), document('identity-pending', 'passport', { verification_status: 'under_review', onboarding_application_id: 'application-1', expiry_date: '2026-12-01' })],
  drivers: [{ id: 'driver-1', display_name: ' ', full_name: 'Canonical Driver', company_id: 'company-1' }],
  vehicles: [{ id: 'vehicle-1', registration: '', reg_plate: '', reg: ' kn71fdy ', company_id: 'company-1' }],
  companies: [{ id: 'company-1', name: 'Example Company' }],
  onboarding_applications: [{ id: 'application-1', email: 'applicant@example.test', account_type: 'individual_driver', company_id: 'company-1', payload: { full_name: 'Example Applicant' } }],
};
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  private bounds: number[] | null = null;
  private ordering: Array<{ column: string; ascending: boolean }> = [];
  constructor(private table: string) {}
  select() { return this; }
  in(column: string, values: unknown[]) {
    if (['driver_documents', 'vehicle_documents'].includes(this.table) && column === 'status' && values.some(value => !['pending', 'approved', 'rejected', 'expired'].includes(String(value)))) throw new Error('Invalid doc_status');
    this.predicates.push(row => values.includes(row[column])); return this;
  }
  eq(column: string, value: string) { return this.in(column, [value]); }
  lt(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && String(row[column]) < value); return this; }
  gte(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && String(row[column]) >= value); return this; }
  lte(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && String(row[column]) <= value); return this; }
  or(filter: string) {
    mocks.queries.push(filter);
    const pattern = filter.match(/^doc_type\.ilike\.([^,]+)/)?.[1];
    if (!pattern || !/^[%\p{L}\p{N}]+$/u.test(pattern)) throw new Error('Unsafe type pattern');
    const matcher = new RegExp(`^${pattern.replace(/%/g, '.*')}$`, 'iu');
    const aliases = filter.match(/doc_type\.in\.\(([^)]+)\)/)?.[1].split(',') ?? [];
    this.predicates.push(row => matcher.test(String(row.doc_type)) || aliases.includes(String(row.doc_type))); return this;
  }
  order(column: string, options?: { ascending?: boolean }) { this.ordering.push({ column, ascending: options?.ascending !== false }); return this; }
  range(from: number, to: number) { this.bounds = [from, to]; return this; }
  then(resolve: (value: { data: Row[]; count: number; error: null }) => unknown) {
    const filtered = tables[this.table].filter(row => this.predicates.every(predicate => predicate(row))).sort((left, right) => {
      for (const sort of this.ordering) { const compared = String(left[sort.column] ?? '').localeCompare(String(right[sort.column] ?? '')); if (compared) return sort.ascending ? compared : -compared; } return 0;
    });
    return Promise.resolve({ data: this.bounds ? filtered.slice(this.bounds[0], this.bounds[1] + 1) : filtered, count: filtered.length, error: null }).then(resolve);
  }
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T12:00:00Z')); mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' }); mocks.from.mockReset(); mocks.from.mockImplementation(table => new Query(table)); mocks.queries = []; });
afterEach(() => { vi.useRealTimers(); });
describe('Document Review server filters', () => {
  it('filters before deep family pagination and preserves exact filtered totals', async () => {
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?family=driver&search=Driving%20Licence&page=51&limit=25'));
    expect(response.status).toBe(200); const body = await response.json();
    expect(body.pagination).toMatchObject({ page: 51, total: 1307, hasNextPage: true });
    expect(body.rows).toHaveLength(25);
    expect(body.rows[0]).toMatchObject({ id: 'driver-doc-00056', entity_name: 'Canonical Driver', company_name: 'Example Company' });
  });
  it('finds vehicle Motor Insurance by its displayed label without confusing generic driver insurance', async () => {
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?search=Motor%20Insurance'));
    const body = await response.json(); expect(response.status).toBe(200);
    expect(body.pagination.total).toBe(1); expect(body.rows[0]).toMatchObject({ id: 'vehicle-insurance', entity_name: 'KN71FDY' });
  });
  it('finds Goods in Transit through the commercial insurance label', async () => {
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?search=Goods%20in%20Transit'));
    const body = await response.json(); expect(body.pagination.total).toBe(1); expect(body.rows[0].id).toBe('vehicle-git');
  });
  it('uses source-valid approved and pending status predicates across all families', async () => {
    const approved = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?status=approved'));
    expect(approved.status).toBe(200); expect((await approved.json()).pagination.total).toBe(1313);
    const pending = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?status=pending'));
    const body = await pending.json(); expect(pending.status).toBe(200); expect(body.pagination.total).toBe(1); expect(body.rows[0].id).toBe('identity-pending');
  });
  it('includes expiry today in the warning window and does not mark it expired early', async () => {
    const soon = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?status=expiring_soon'));
    const body = await soon.json(); expect(body.rows[0]).toMatchObject({ id: 'identity-pending', is_expired: false }); expect(body.summary.expiring_soon).toBe(1);
    const expired = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?status=expired'));
    expect((await expired.json()).pagination.total).toBe(0);
  });
  it('keeps historical approval separate from current expiry', async () => {
    const original = tables.driver_documents[0].expiry_date;
    tables.driver_documents[0].expiry_date = '2026-11-30';
    try {
      const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?family=driver&status=approved&search=licence&page=53&limit=25'));
      const body = await response.json();
      expect(body.pagination.total).toBe(1307);
      expect(body.rows.find((row: Row) => row.id === 'driver-doc-00000')).toMatchObject({ status: 'approved', is_expired: true });
    } finally { tables.driver_documents[0].expiry_date = original; }
  });
  it('rejects unsupported status, overlong searches and punctuation-only searches', async () => {
    for (const search of ['status=verified', `search=${'a'.repeat(121)}`, 'search=%25%2C%28%29']) {
      const response = await GET(new NextRequest(`https://example.test/api/super-admin/compliance/documents?${search}`)); expect(response.status).toBe(400);
    }
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('cannot inject PostgREST filter structure through the search text', () => {
    const filters = parseDocumentFilters(new URLSearchParams({ search: 'passport),status.eq.approved' }));
    applyDocumentFilters(new Query('driver_identity_documents'), 'identity', filters, '2026-12-01', '2026-12-31');
    expect(mocks.queries[0]).toBe('doc_type.ilike.%passport%status%eq%approved%');
  });
  it('checks owner authority before any filtered source reads', async () => {
    mocks.owner.mockResolvedValue(null);
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/documents?search=passport'));
    expect(response.status).toBe(403); expect(mocks.from).not.toHaveBeenCalled();
  });
});
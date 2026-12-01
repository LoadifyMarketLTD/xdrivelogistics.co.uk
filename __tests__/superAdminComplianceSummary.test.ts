import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ owner: vi.fn(), from: vi.fn(), selects: [] as unknown[], missingCount: false, blankError: false }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({ isSupabaseAdminConfigured: true, supabaseAdmin: { from: mocks.from } }));
vi.mock('../app/api/_lib/platformFlags', () => ({ getGlobalSettingNumber: async () => 30 }));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner', () => ({ verifyPlatformOwner: mocks.owner }));
import { GET } from '../app/api/super-admin/compliance/summary/route';

type Row = Record<string, string | null>;
const records: Record<string, Row[]> = {
  driver_documents: Array.from({ length: 1501 }, () => ({ status: 'approved', expiry_date: '2027-12-01' })),
  vehicle_documents: [{ status: 'pending', expiry_date: '2026-12-15' }, { status: 'rejected', expiry_date: '2026-11-30' }],
  company_documents: Array.from({ length: 501 }, () => ({ status: 'approved', expiry_date: null })),
  driver_identity_documents: [{ verification_status: 'unverified', expiry_date: '2026-12-01' }, { verification_status: 'verified', expiry_date: '2026-11-01' }, { verification_status: 'unknown', expiry_date: null }, { verification_status: 'under_review', expiry_date: '2026-12-10' }],
};
class Query {
  private predicates: Array<(row: Row) => boolean> = [];
  constructor(private table: string) {}
  select(_columns: string, options: unknown) { mocks.selects.push(options); return this; }
  in(column: string, values: string[]) { if (['driver_documents', 'vehicle_documents'].includes(this.table) && column === 'status' && values.some(value => !['pending', 'approved', 'rejected', 'expired'].includes(value))) throw new Error('Invalid doc_status enum value'); this.predicates.push(row => values.includes(row[column] ?? '')); return this; }
  eq(column: string, value: string) { this.predicates.push(row => row[column] === value); return this; }
  lt(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && row[column]! < value); return this; }
  gte(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && row[column]! >= value); return this; }
  lte(column: string, value: string) { this.predicates.push(row => typeof row[column] === 'string' && row[column]! <= value); return this; }
  then(resolve: (value: { count: number | null; error: { message: string } | null }) => unknown) { return Promise.resolve({ count: mocks.missingCount ? null : records[this.table].filter(row => this.predicates.every(predicate => predicate(row))).length, error: mocks.blankError ? { message: '' } : null }).then(resolve); }
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  mocks.selects = []; mocks.missingCount = false; mocks.blankError = false;
  mocks.from.mockReset(); mocks.from.mockImplementation(table => new Query(table));
  mocks.owner.mockReset(); mocks.owner.mockResolvedValue({ id: 'owner' });
});

describe('Exact global compliance summary', () => {
  it('counts every record beyond row caps without fetching document contents', async () => {
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/summary'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ exact: true, scope: 'all_documents', summary: { total: 2008, approved: 2003, pending: 3, rejected: 1, expired: 2, expiring_soon: 3, expiry_warning_days: 30 } });
    expect(mocks.selects).toHaveLength(24);
    expect(mocks.selects.every(options => JSON.stringify(options) === JSON.stringify({ count: 'exact', head: true }))).toBe(true);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    vi.useRealTimers();
  });
  it('does not turn unavailable counts into zero or partial totals', async () => {
    mocks.missingCount = true;
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/summary'));
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty('summary');
    vi.useRealTimers();
  });
  it('returns a nonempty explanation when a failed HEAD request has no error body', async () => {
    mocks.blankError = true;
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/summary'));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error).toBe('Compliance totals could not be read. Please refresh.');
    expect(body).not.toHaveProperty('summary');
    vi.useRealTimers();
  });
  it('rejects access before reading any counts without owner authority', async () => {
    mocks.owner.mockResolvedValue(null);
    const response = await GET(new NextRequest('https://example.test/api/super-admin/compliance/summary'));
    expect(response.status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

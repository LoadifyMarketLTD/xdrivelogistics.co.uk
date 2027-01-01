import fs from 'node:fs';
import path from 'node:path';

describe('CX-benchmark available vehicles discovery', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/api/availability/nearby/route.ts'),
    'utf8',
  );

  it('exposes XDrive member identity and vehicle capability for exchange discovery', () => {
    expect(source).toContain('member_name: company.name ?? null');
    expect(source).toContain('member_code: company.xd_id ?? null');
    expect(source).toContain('vehicle_type: vehicle?.type ?? null');
    expect(source).toContain('pallets_capacity: vehicle?.pallets_capacity ?? null');
    expect(source).toContain('has_tail_lift: vehicle?.has_tail_lift ?? null');
  });

  it('preserves exact-location privacy for other companies', () => {
    expect(source).toContain("scope: 'exchange'");
    expect(source).toContain('lat: Number(row.exchange_lat)');
    expect(source).toContain('lng: Number(row.exchange_lng)');
    expect(source).not.toContain("scope: 'exchange',\n      driver_id");
    expect(source).not.toContain("scope: 'exchange',\n      lat: Number(row.exact_lat)");
  });

  it('requires current opt-in availability and active app access, including during bookings under the canonical policy', () => {
    expect(source).toContain("availability_status ?? '').toLowerCase() === 'available'");
    // MAIN 6d9b88aa intentionally removed the blanket active-booking exclusion;
    // availability remains explicit opt-in, fresh and access-gated.
    expect(source).toContain("driver.app_access === true");
    expect(source).toContain(".gt('available_until', now.toISOString())");
    expect(source).toContain(".gte('recorded_at', freshnessCutoff)");
    expect(source).toContain('if (!eligibleDriverIds.has(driverId)) return [];');
    expect(source).not.toContain('driversWithActiveJobs');
  });
});

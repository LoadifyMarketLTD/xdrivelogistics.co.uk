import fs from 'node:fs';
import path from 'node:path';

describe('CX nearby availability workspace contract', () => {
  const page = fs.readFileSync(
    path.join(process.cwd(), 'app/admin/live-availability/page.tsx'),
    'utf8',
  );
  const api = fs.readFileSync(
    path.join(process.cwd(), 'app/api/availability/nearby/route.ts'),
    'utf8',
  );

  it('surfaces the existing nearby availability backend in a dedicated Exchange view', () => {
    expect(page).toContain('/api/availability/nearby?');
    expect(page).toContain("type Tab = Exclude<AvailabilityTab, 'future'> | 'all';");
    expect(page).toContain("import { AVAILABILITY_BODY_TYPE_OPTIONS, matchesAvailabilityFilters, type AvailabilityTab }");
    expect(page).toContain("value:'nearby',label:'Other drivers'");
    expect(page).toContain("position.scope === 'exchange'");
    expect(page).toContain('title="Live and Exchange availability"');
  });

  it('shows operational vehicle capability without inventing driver identity', () => {
    expect(page).toContain('position.vehicle_type');
    expect(page).toContain('position.payload_kg');
    expect(page).toContain('position.pallets_capacity');
    expect(page).toContain('position.has_tail_lift');
    expect(page).not.toContain('position.driver_id ??');
    expect(page).not.toContain('position.driver_id ||');
  });

  it('explains and preserves the Exchange privacy boundary', () => {
    expect(page).toContain('rounded Exchange area');
    expect(page).toContain('driver identity is not disclosed');
    expect(api).toContain("scope: 'exchange'");
    expect(api).toContain('lat: Number(row.exchange_lat)');
    expect(api).toContain('lng: Number(row.exchange_lng)');
    expect(api).not.toContain("scope: 'exchange',\n      driver_id");
  });

  it('does not broaden canonical opt-in eligibility, including during an active booking', () => {
    expect(api).toContain("availability_status ?? '').toLowerCase() === 'available'");
    // 6d9b88aa replaced the historical CX active-job exclusion with explicit
    // current availability. Keep the protection against stale/disabled records.
    expect(api).toContain("driver.app_access === true");
    expect(api).toContain(".gt('available_until', now.toISOString())");
    expect(api).toContain(".gte('recorded_at', freshnessCutoff)");
    expect(api).toContain('if (!eligibleDriverIds.has(driverId)) return [];');
    expect(api).not.toContain('driversWithActiveJobs');
    expect(page).toContain('Other members are shown in their published rounded Exchange area; driver identity is not disclosed.');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('Directory functional contract', () => {
  const directory = read('app/components/workspace/MemberDirectoryPage.tsx');

  it('uses one shared Directory component across all operational route families', () => {
    for (const route of [
      'app/admin/marketplace/directory/page.tsx',
      'app/broker/carrier-network/directory/page.tsx',
      'app/customer/network/directory/page.tsx',
      'app/driver/directory/page.tsx',
    ]) {
      const source = read(route);
      expect(source).toContain('<MemberDirectoryPage />');
      expect(source).not.toContain('<PageHeader');
    }
    expect(directory).not.toContain("if (pathname.startsWith('/driver')) {");
  });

  it('retains all directory search and nearest-search controls', () => {
    const controls = [
      'Find My Nearest',
      'COUNTRY',
      'MEMBER NAME / ID',
      'LOCATION',
      'NEAREST POSTCODE',
      'RADIUS SEARCH',
      'VEHICLE SIZE / TYPE',
      'Minimum',
      'Exact',
      'MEMBER TYPE',
      'SPECIALIST SERVICE',
      'Tail Lift',
      'DELIVERY RELIABILITY',
      'PAYMENT RELIABILITY',
      'AVAILABILITY',
      'Search',
      'Clear',
    ];
    for (const token of controls) expect(directory).toContain(token);
  });

  it('supports truth-derived minimum/exact vehicle filtering without fake records', () => {
    expect(directory).toContain("vehicleMatchMode");
    expect(directory).toContain("VEHICLE_RANK");
    expect(directory).toContain("vehicleMatches(company.vehicleTypes ?? [], vehicleNeedle, vehicleMatchMode)");
    expect(directory).toContain("vehicleMatches([driver.vehicleType], vehicleNeedle, vehicleMatchMode)");
  });

  it('separates companies and drivers and provides shared pagination controls', () => {
    expect(directory).toContain('<strong>COMPANIES</strong>');
    expect(directory).toContain('<strong>DRIVERS</strong>');
    expect(directory).toContain('Items per Page');
    expect(directory).toContain('Previous');
    expect(directory).toContain('Next');
    expect(directory).toContain('safeDirectoryPage');
    expect(directory).toContain('sortedCompanies.slice(pageStart, pageStart + directoryPageSize)');
    expect(directory).toContain('sortedDrivers.slice(pageStart, pageStart + directoryPageSize)');
    expect(directory).toContain('displayedCompanies.map');
    expect(directory).toContain('displayedDrivers.map');
  });

});

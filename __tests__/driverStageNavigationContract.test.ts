import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { navigationDestination, navigationUrl } from '../lib/jobs/driverNavigationLinks';

const source = readFileSync(new URL('../app/components/workspace/DriverJobExecutionPage.tsx', import.meta.url), 'utf8');

describe('driver stage navigation contract', () => {
  it('offers Google Maps and Waze while travelling to pickup or delivery', () => {
    expect(source).toContain("currentStatus === 'on_my_way' ? 'pickup'");
    expect(source).toContain("currentStatus === 'in_transit' ? 'delivery'");
    expect(source).toContain("navigationUrl(address,postcode,'navigate')");
    expect(source).toContain('href={mapsUrl(navigationAddress,navigationPostcode)}');
    expect(source).toContain('href={wazeUrl(navigationAddress,navigationPostcode)}');
    expect(source).toContain('https://www.waze.com/ul?q=');
    expect(source).toContain('Google Maps ? {navigationStage');
    expect(source).toContain('Waze ? {navigationStage');
    expect(source).toContain('navigationStage && navigationAddress');
  });
  it('uses the real navigation helper without inventing missing destination details', () => {
    const url = navigationUrl('Fixture Street','BB1 1AA','navigate');
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent('Fixture Street, BB1 1AA'));
    expect(navigationDestination('BB1, BB1','BB1')).toBe('BB1');
    expect(navigationUrl(null,null,'navigate')).toBeNull();
    expect(navigationUrl(null,'BB1','navigate')).toBe('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent('BB1, United Kingdom'));
  });
});

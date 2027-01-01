import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Driver booking storyboard page 2', () => {
  it('renders an isolated on-my-way-to-pickup page for the real lifecycle state', () => {
    const source=fs.readFileSync(path.join(process.cwd(),'app/components/workspace/DriverJobExecutionPage.tsx'),'utf8');
    expect(source).toContain("approvedScreen.number===2 && currentStatus==='on_my_way'");
    expect(source).toContain('<OnMyWayToPickupStep');
  });

  it('keeps page 2 focused on the pickup map, collection details and arrival action', () => {
    const source=fs.readFileSync(path.join(process.cwd(),'app/driver-pwa-fresh/bookings/[id]/workflow/OnMyWayToPickupStep.tsx'),'utf8');
    expect(source).toContain('On My Way to Pickup');
    expect(source).toContain('Collection Details');
    expect(source).toContain('Choose navigation app');
    expect(source).toContain('https://waze.com/ul?q=');
    expect(source).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    expect(source).toContain('https://maps.apple.com/?daddr=');
    expect(source.match(/encodeURIComponent\(address\)/g)).toHaveLength(3);
    expect(source).toContain('rel="noopener noreferrer"');
    expect(source).toContain('<PrimaryAction disabled={working} onClick={onNext}>');
    expect(source).toContain('You can confirm manually even without GPS.');
    expect(source).toContain('On Site at Pickup');
  });

  it('does not retain the corrupted map attribution encoding', () => {
    const source=fs.readFileSync(path.join(process.cwd(),'app/driver-pwa-fresh/BookingRouteMap.tsx'),'utf8');
    expect(source).toContain('© OpenStreetMap contributors');
    expect(source).not.toContain('┬®');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { publicTownArea } from '../app/api/driver/_lib/marketplacePublic';

describe('CX vs XDrive driver load board contract', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/api/driver/marketplace/loads/route.ts'),
    'utf8',
  );

  it('does not treat missing visibility as public Exchange visibility', () => {
    expect(source).toContain("if (visibility === 'exchange') return true");
    expect(source).toContain("if (visibility !== 'direct') return false");
    expect(source).not.toContain("if (!visibility || visibility === 'exchange') return true");
  });

  it('filters expired exchange posts before returning list or detail', () => {
    expect(source).toContain('function exchangePostActive');
    expect(source).toContain('exchange_expires_at');
    expect(source).toContain('if (!exchangePostActive(job)) return false');
  });

  it('shows the active quote at carrier-company level when a company context exists', () => {
    expect(source).toContain("bidQuery.eq('company_id', driver.companyId)");
    expect(source).toContain("bidQuery.eq('bidder_user_id', driver.userId)");
  });

  it.each([
    ['Blackburn', 'Blackburn'],
    ['  Erith  ', 'Erith'],
    ['101 Cornelian Street', 'BB1'],
    ['BB1 9QL', 'BB1'],
    ['London Borough of Bexley', 'BB1'],
    [null, 'BB1'],
  ])('projects public town %s without street or full postcode leakage', (city, expected) => {
    expect(publicTownArea(city, 'BB1 9QL', 'GB', 'Collection area TBC')).toBe(expected);
  });
  it('keeps exact pickup and delivery coordinates out of the pre-award response while allowing internal routing', () => {
    expect(source).toContain("pickup_area: publicTownArea(job.pickup_city, job.pickup_postcode");
    expect(source).toContain("pickup_postcode_area: publicOutcode(job.pickup_postcode)");
    expect(source).toContain("pickup_postcode_full: null");
    expect(source).toContain("delivery_area: publicTownArea(job.delivery_city, job.delivery_postcode");
    expect(source).toContain("delivery_postcode_area: publicOutcode(job.delivery_postcode)");
    expect(source).toContain("delivery_postcode_full: null");
    expect(source).toContain('distance_to_pickup_miles: marketplaceNumber(job.distance_to_pickup_miles)');
    expect(source).toContain('pickup_eta_minutes: marketplaceNumber(job.pickup_eta_minutes)');
    expect(source).not.toContain('pickup_lat: marketplaceNumber(job.pickup_lat)');
    expect(source).not.toContain('pickup_lng: marketplaceNumber(job.pickup_lng)');
    expect(source).not.toContain('delivery_lat: marketplaceNumber(job.delivery_lat)');
    expect(source).not.toContain('delivery_lng: marketplaceNumber(job.delivery_lng)');
  });
});

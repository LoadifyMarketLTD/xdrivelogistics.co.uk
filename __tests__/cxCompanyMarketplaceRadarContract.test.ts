import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('CX-close Company Marketplace Freight Radar', () => {
  const marketplace = ['useCompanyMarketplaceController.ts','CompanyAdminMarketplace.tsx'].map(file=>read('app/components/workspace/'+file)).join('\n');
  const radar = read('app/components/workspace/MarketplaceLoadMap.tsx');
  const css = read('app/components/workspace/MarketplaceLoadMap.css');
  const api = read('app/api/marketplace/company/route.ts');

  it('maps the same visible search results by public pickup outcode', () => {
    expect(marketplace).toContain('pickupPostcode: load.pickup_postcode');
    expect(marketplace).toContain('deliveryPostcode: load.delivery_postcode');
    expect(marketplace).toContain('postedAt: load.exchange_posted_at');
    expect(radar).toContain('usePublicOutcodeCoordinates(outcodes)');
    expect(read('app/components/workspace/usePublicPickupRadius.ts')).toContain('/api/location/postcode-area?q=');
    expect(read('app/api/location/postcode-area/route.ts')).toContain('api.postcodes.io/outcodes/');
    expect(radar).toContain('publicOutcodeFor');
    expect(radar).toContain('Pre-award radar routes use public pickup and delivery postcode/outcode centroids only');
  });

  it('does not consume exact pre-award pickup coordinates even if a legacy field is supplied', () => {
    expect(radar).toContain('Legacy field is accepted but intentionally ignored pre-award');
    expect(radar).not.toContain('load.pickupCoordinates!');
    expect(api).toContain('pickupCoordinates: null');
    expect(api).toContain('deliveryCoordinates: null');
  });

  it('renders privacy-safe pickup-to-delivery direction from public outcodes', () => {
    expect(radar).toContain('publicDeliveryOutcodeFor');
    expect(radar).toContain('L.polyline');
    expect(radar).toContain('marketplace-radar-direction-icon');
    expect(radar).toContain('Dashed arrow = pickup');
    expect(radar).not.toContain('load.deliveryCoordinates!');
  });

  it('clusters loads and exposes contextual Details / Quote Now from the selected area', () => {
    expect(radar).toContain('RadarCluster');
    expect(radar).toContain('selectedClusterKey');
    expect(radar).toContain('loads in this public pickup area');
    expect(radar).toContain('Quote Now');
    expect(radar).toContain('Details');
    expect(marketplace).toContain('onQuote={id=>');
    expect(marketplace).toContain('onDetails={');
  });

  it('applies the Company Admin quote permission to the radar action and its callback', () => {
    const admin = read('app/components/workspace/CompanyAdminMarketplace.tsx');
    expect(admin).toContain('canQuote={id=>');
    expect(admin).toContain('Boolean(l&&canQuoteLoad(l))');
    expect(admin).toContain('if(l&&canQuoteLoad(l))openQuote(l)');
    expect(radar).toContain('onQuote && (!canQuote || canQuote(load.id))');
  });

  it('shows freshness using the existing exchange posted timestamp', () => {
    expect(radar).toContain('ageMinutes(load.postedAt)');
    expect(radar).toContain('freshest <= 10');
    expect(marketplace).toContain('postedAt: load.exchange_posted_at');
  });

  it('uses the measured XDrive workspace geometry', () => {
    expect(css).toContain('var(--ws-tab-h, 28px)');
    expect(css).toContain('var(--ws-panel-head-h, 36px)');
    expect(css).toContain('var(--ws-table-row-h, 42px)');
    expect(css).toContain('var(--ws-radius, 4px)');
    expect(marketplace).not.toContain("flex: '0 0 185px'");
    expect(marketplace).not.toContain('height: 38');
    expect(marketplace).not.toContain('fontSize: 11.5');
  });

  it('does not couple Radar to Super Admin', () => {
    expect(marketplace).not.toContain('/super-admin');
    expect(radar).not.toContain('/super-admin');
    expect(api).not.toContain('/super-admin');
  });
});

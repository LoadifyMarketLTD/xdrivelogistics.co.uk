import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('CX-close Driver marketplace radar / quote / invoice contract', () => {
  const advancedSearch = read('app/driver/loads/search/page.tsx');
  const searchApi = read('app/api/driver/search-loads/route.ts');
  const vehicleRange = read('lib/vehicleSizeRange.ts');
  const radar = read('app/driver/_components/DriverMarketplaceRadarMap.tsx');
  const quoteModal = read('app/driver/_components/MarketplaceQuoteModal.tsx');
  const sharedQuoteDialog = read('app/components/workspace/MarketplaceQuoteNowDialog.tsx');
  const invoicePreview = read('app/driver/_components/DriverInvoicePreviewModal.tsx');
  const invoiceRoute = read('app/api/driver/finance/invoices/[id]/preview/route.ts');
  const layout = read('app/driver/layout.tsx');

  it('keeps list and Interactive Freight Radar Map as two presentations of the same advanced search results', () => {
    expect(advancedSearch).toContain("type SearchView = 'list' | 'map'");
    expect(advancedSearch).toContain('Interactive Freight Radar Map');
    expect(advancedSearch).toContain('<DriverMarketplaceRadarMap loads={radarLoads} />');
    expect(advancedSearch).toContain('OperationalExpandAllControl');
    expect(advancedSearch).toContain('Save as Default');
    expect(advancedSearch).toContain('On Demand');
    expect(advancedSearch).toContain('Regular Load');
    expect(advancedSearch).toContain('Daily Hire');
  });

  it('supports a canonical minimum/maximum vehicle range without forcing specialist capabilities into a fake size order', () => {
    expect(advancedSearch).toContain('Minimum vehicle');
    expect(advancedSearch).toContain('Maximum vehicle');
    expect(advancedSearch).toContain('minVehicle: activeFilters.minVehicle');
    expect(advancedSearch).toContain('maxVehicle: activeFilters.maxVehicle');
    expect(advancedSearch).toContain('Minimum vehicle must not be larger than maximum vehicle.');
    expect(searchApi).toContain("searchParams.get('minVehicle')");
    expect(searchApi).toContain("searchParams.get('maxVehicle')");
    expect(searchApi).toContain('vehicleMatchesMarketplaceSizeRange');
    expect(vehicleRange).toContain('MARKETPLACE_VEHICLE_SIZE_ORDER');
    expect(vehicleRange).toContain('Specialist capabilities');
    expect(vehicleRange).not.toContain("'hiab',");
    expect(vehicleRange).not.toContain("'moffett',");
    expect(vehicleRange).not.toContain("'adr_vehicle',");
  });

  it('keeps the Driver radar privacy-safe by locating public outcodes rather than accepting private job coordinates', () => {
    expect(radar).toContain('pickupPostcode');
    expect(radar).toContain('deliveryPostcode');
    expect(radar).toContain('L.polyline');
    expect(radar).toContain('driver-radar-direction-icon');
    expect(radar).toContain('Dashed arrow = pickup → delivery direction using public outcodes');
    expect(radar).toContain('usePublicOutcodeCoordinates(outcodes)');
    expect(read('app/components/workspace/usePublicPickupRadius.ts')).toContain('/api/location/postcode-area?q=');
    expect(read('app/api/location/postcode-area/route.ts')).toContain('api.postcodes.io/outcodes/');
    expect(radar).toContain('public pickup and delivery postcode/outcode centroids only');
    expect(radar).not.toContain('pickup_lat');
    expect(radar).not.toContain('pickup_lng');
    expect(radar).not.toContain('delivery_lat');
    expect(radar).not.toContain('delivery_lng');
  });

  it('keeps Quote Now contextual while carrying the shared rich quote payload', () => {
    expect(advancedSearch).toContain("fetch('/api/driver/bids'");
    expect(advancedSearch).toContain('jobId: quoteTarget.id');
    expect(advancedSearch).toContain('baseAmount: quote.baseAmount');
    expect(advancedSearch).toContain('additionalExtrasGbp: quote.additionalExtrasGbp');
    expect(advancedSearch).toContain('message: quote.message');
    expect(advancedSearch).toContain('<MarketplaceQuoteModal');
    expect(quoteModal).toContain('<MarketplaceQuoteNowDialog');
    expect(sharedQuoteDialog).toContain('<CarrierQuoteInformation');
    expect(sharedQuoteDialog).toContain('onCurrencyChange(event.target.value)');
    expect(sharedQuoteDialog).toContain('Your Quote');
    expect(sharedQuoteDialog).toContain('onExtraAmountChange');
    expect(sharedQuoteDialog).toContain('Total:');
    expect(sharedQuoteDialog).toContain('Submit Quote');
  });

  it('keeps contextual invoice preview behind the existing authenticated PDF endpoint', () => {
    expect(invoicePreview).toContain('/api/driver/finance/invoices/${encodeURIComponent(invoiceId)}/preview');
    expect(invoicePreview).toContain('Authorization: `Bearer ${token}`');
    expect(invoicePreview).toContain('URL.createObjectURL(blob)');
    expect(invoicePreview).toContain('URL.revokeObjectURL(objectUrl)');
    expect(invoicePreview).toContain('Return to Diary');
    expect(invoiceRoute).toContain('requireDriverFinanceAccess(request)');
    expect(invoiceRoute).toContain(".eq('company_id', access.context.companyId)");
    expect(invoiceRoute).toContain("'Content-Type': 'application/pdf'");
    expect(invoiceRoute).toContain("'Content-Disposition': `inline;");
  });

  it('does not restore the rejected CX stylesheet', () => {
    expect(layout).not.toContain('driver-cx-loads-convergence.css');
    expect(advancedSearch).not.toContain('driver-cx-loads-convergence.css');
  });

  it('does not introduce Super Admin coupling', () => {
    expect(advancedSearch).not.toContain('/super-admin');
    expect(searchApi).not.toContain('/super-admin');
    expect(radar).not.toContain('/super-admin');
    expect(quoteModal).not.toContain('/super-admin');
    expect(invoicePreview).not.toContain('/super-admin');
  });
});

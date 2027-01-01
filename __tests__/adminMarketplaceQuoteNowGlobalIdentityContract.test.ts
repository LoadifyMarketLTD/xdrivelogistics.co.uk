import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

const adminMarketplace = read('app/components/workspace/MarketplaceOperationalDialogs.tsx');
const sharedQuoteDialog = read('app/components/workspace/MarketplaceQuoteNowDialog.tsx');
const driverQuoteModal = read('app/driver/_components/MarketplaceQuoteModal.tsx');
const driverLoads = read('app/driver/loads/page.tsx');
const driverSearch = read('app/driver/loads/search/page.tsx');
const driverLoadDetail = read('app/driver/loads/[id]/page.tsx');
const driverBidRoute = read('app/api/driver/bids/route.ts');
const originalSheet = read('app/components/workspace/hercules/original/components/ui/sheet.tsx');
const originalLoad = read('app/components/workspace/hercules/original/routes/_app/-components/load-detail-sheet.tsx');

describe('Admin Marketplace Quote Now global visual identity contract', () => {
  it('keeps one shared Admin Marketplace Quote Now renderer as the canonical visual model', () => {
    expect(adminMarketplace).toContain("import MarketplaceQuoteNowDialog from './MarketplaceQuoteNowDialog'");
    expect(adminMarketplace).toContain('<MarketplaceQuoteNowDialog');
    expect(driverQuoteModal).toContain("import MarketplaceQuoteNowDialog");
    expect(driverQuoteModal).toContain('<MarketplaceQuoteNowDialog');

    for (const token of [
      '<Sheet open', '<SheetContent', '<SheetHeader', '<SheetTitle', 'target.reference', 'load.customer',
      'Choose currency', 'My Quotes', 'Additional charge type', 'Additional charge amount', 'Add Extra',
      'Total:', 'Notes to Customer (Optional)', 'Submit Quote', 'CarrierQuoteInformation', 'CARRIER_QUOTE_TABS',
    ]) {
      expect(sharedQuoteDialog).toContain(token);
    }
  });

  it('uses that one shared renderer on every Driver quote entry surface', () => {
    expect(driverLoads).toContain('MarketplaceQuoteModal');
    expect(driverSearch).toContain('MarketplaceQuoteModal');
    expect(driverLoadDetail).toContain('MarketplaceQuoteModal');

    expect(driverLoads).not.toContain('driver-inline-quote--marketplace"><div className="driver-filter-field"><label>Your quote');
    expect(driverLoadDetail).not.toContain('id="marketplace-quote-amount"');

    expect(sharedQuoteDialog).toContain('maxWidth: \'min(100vw, 42rem)\'');
    expect(sharedQuoteDialog).toContain('overflow-y-auto');
    expect(sharedQuoteDialog).toContain('value={vehicleValue}');
    expect(sharedQuoteDialog).toContain('onCurrencyChange(event.target.value)');
  });

  it('keeps the Original load-detail sheet, accessible modal identity and exact validation gates', () => {
    expect(sharedQuoteDialog).toContain('original/components/ui/sheet');
    expect(originalSheet).toContain('data-slot="sheet-content"');
    expect(originalLoad).toContain('SheetContent');
    expect(sharedQuoteDialog).toContain('closeLabel="Close quote panel"');
    expect(sharedQuoteDialog).toContain('if (readOnlyContent || working || !(Number(amount) > 0) || !(total > 0) || !eta) return;');
    expect(sharedQuoteDialog).toContain('onSubmit({ service, etaToCollection: eta, validityHours: validity })');
    expect(sharedQuoteDialog).toContain('disabled={working || !(total > 0) || !eta}');
    expect(sharedQuoteDialog).not.toContain('workspace-measured-cx-baseline');
    expect(sharedQuoteDialog).not.toContain('xdrive-quote-modal__');
  });

  it('preserves Driver quote capability while carrying base price and extras separately', () => {
    expect(driverBidRoute).toContain('baseAmount?: unknown;');
    expect(driverBidRoute).toContain('additionalExtrasGbp?: unknown;');
    expect(driverBidRoute).toContain('baseAmount: body?.baseAmount == null ? null : Number(body.baseAmount)');
    expect(driverBidRoute).toContain('additionalExtrasGbp: body?.additionalExtrasGbp == null ? null : Number(body.additionalExtrasGbp)');

    for (const surface of [driverLoads, driverSearch, driverLoadDetail]) {
      expect(surface).toContain('baseAmount: quote.baseAmount');
      expect(surface).toContain('additionalExtrasGbp: quote.additionalExtrasGbp');
      expect(surface).toContain('message: quote.message');
    }
  });
});

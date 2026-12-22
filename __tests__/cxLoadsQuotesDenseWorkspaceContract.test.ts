import fs from 'node:fs';
import path from 'node:path';

const source = ['CompanyAdminMarketplace.tsx', 'CompanyExchangeQuotes.tsx', 'useCompanyMarketplaceController.ts', 'MarketplaceSearchFields.tsx', 'MarketplaceOperationalDialogs.tsx'].map(file => fs.readFileSync(path.join(process.cwd(), 'app/components/workspace', file), 'utf8')).join('\n');

describe('Hercules Loads and Quotes workspaces', () => {
  it('keeps Loads as the original marketplace with advanced search, details and map', () => {
    expect(source).toContain('<MarketplaceSearchFields');
    expect(source).not.toContain('carrier-exchange-rail');
    expect(source).toContain('Quote Now');
    expect(source).toContain('Load notes');
    expect(source).toContain('View Details');
    expect(source).toContain('List View');
    expect(source).toContain('<MarketplaceLoadMap');
    expect(source).toContain('Expand All Entries');
  });

  it('keeps all real marketplace search capabilities available after compaction', () => {
    for (const field of ['Minimum vehicle size','Maximum vehicle size','Job Description','Posted within','Pickup from','Pickup to','Budget','Recent searches','Save Default']) {
      expect(source).toContain(field);
    }
    expect(source).toContain('loadLoads(1, true)');
    expect(source).toContain('marketplaceVehicleSizeRank');
  });

  it('renders the dedicated Quotes route without Marketplace KPI/navigation duplication', () => {
    expect(source).toContain("initialTab?: 'loads' | 'bids' | 'won'");
    expect(source).toContain("const [tab] = useState<'loads' | 'bids' | 'won'>(initialTab)");
    expect(source).toContain('Pickup Time Within');
    expect(source).toContain('Delivery Time Within');
    expect(source).toContain('Load ID / Ref');
    expect(source).toContain('Booked by');
  });

  it('preserves real quote lifecycle actions and privacy-safe data', () => {
    expect(source).toContain("const ACTIVE = ['submitted', 'viewed', 'shortlisted']");
    expect(source).toContain('Cancel Quote');
    expect(source).toContain('quoteMessage');
    expect(source).not.toContain('Private execution contact');
  });
});

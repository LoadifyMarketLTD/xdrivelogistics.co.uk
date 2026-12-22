import fs from 'node:fs';
import path from 'node:path';

const layout = fs.readFileSync(path.join(process.cwd(), 'app/admin/marketplace/layout.tsx'), 'utf8');
const exchange = ['CompanyAdminMarketplace.tsx', 'CompanyExchangeQuotes.tsx', 'CompanyWonWork.tsx', 'useCompanyMarketplaceController.ts'].map(file => fs.readFileSync(path.join(process.cwd(), 'app/components/workspace', file), 'utf8')).join('\n');

describe('final Loads density cleanup', () => {
  it('does not render a second Marketplace / Directory navigation row below the main navbar', () => {
    expect(layout).not.toContain('Carrier marketplace views');
    expect(layout).not.toContain('Marketplace = available work');
    expect(layout).toContain('return children');
  });

  it('keeps Loads, Quotes and Won Work route-selected instead of rendering duplicate local navigation', () => {
    expect(exchange).toContain("initialTab?: 'loads' | 'bids' | 'won'");
    expect(exchange).toContain("const [tab] = useState<'loads' | 'bids' | 'won'>(initialTab)");
    expect(exchange).toContain("initialTab: 'bids'");
    expect(exchange).toContain("initialTab: 'won'");
    expect(exchange).not.toContain("tabButton('bids', 'My Quotes')");
    expect(exchange).not.toContain('Marketplace operational signals');
  });
});

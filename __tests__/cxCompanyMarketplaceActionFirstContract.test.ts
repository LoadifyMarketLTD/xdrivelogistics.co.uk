import fs from 'node:fs';
import path from 'node:path';

const read=(file:string)=>fs.readFileSync(path.join(process.cwd(),'app/components/workspace',file),'utf8');
const page=read('CompanyAdminMarketplace.tsx')+read('hercules/original/routes/_app/marketplace.tsx');
const controller=read('useCompanyMarketplaceController.ts');
const dialog=read('MarketplaceOperationalDialogs.tsx')+read('MarketplaceQuoteNowDialog.tsx');
const source=page+controller;

describe('Company Marketplace composition', () => {
  it('renders the original Hercules marketplace once, without legacy marketplace chrome', () => {
    expect(source).not.toContain('OperationalSignalStrip');
    expect(source).not.toContain('ExchangeKpiStrip');
    expect(source.match(/<PageHeader/g)).toHaveLength(1);
    expect(source).not.toMatch(/Cx(Load|Quote)Card/);
    expect(source).toContain("initialTab?: 'loads' | 'bids' | 'won'");
  });

  it('keeps Loads, Quotes and Won Work route-selected instead of duplicating local navigation', () => {
    expect(source).toContain("const [tab] = useState<'loads' | 'bids' | 'won'>(initialTab)");
    expect(read('CompanyExchangeQuotes.tsx')).toContain("initialTab: 'bids'");
    expect(read('CompanyWonWork.tsx')).toContain("initialTab: 'won'");
    expect(source).not.toContain("tabButton('bids', 'My Quotes')");
    expect(dialog).toContain('Submit marketplace quote');
    expect(dialog).toContain('Submit Quote');
  });

  it('keeps List View / Map View and global expansion on operational loads', () => {
    expect(source).toContain('Expand All Entries');
    expect(source).toContain('toggleExpandAll');
    expect(source).toContain('List View');
    expect(source).toContain("setViewMode('list')");
    expect(source).toContain('<MarketplaceLoadMap');
  });

  it('keeps the load type filter deterministic without timer-based state races', () => {
    expect(source).toContain('LOAD_TYPES.map(([value,label])=>');
    for (const [value, label] of [['on_demand', 'On Demand'], ['regular_load', 'Regular Load'], ['daily_hire', 'Daily Hire']]) expect(controller).toMatch(new RegExp(`'${value}',\\s*'${label}'`));
    expect(source).toContain("setFilter('loadType',e.target.value)");
    expect(controller).toContain('clearTimeout(timer)');
    expect(controller).toContain('sequence!==loadSequence.current');
  });

  it('does not introduce Super Admin coupling', () => {
    expect(source).not.toContain('/super-admin');
  });
});

import fs from 'node:fs';
import path from 'node:path';

const source = ['CompanyExchangeQuotes.tsx','useCompanyMarketplaceController.ts','MarketplaceOperationalDialogs.tsx','MarketplaceSearchFields.tsx'].map(file => fs.readFileSync(path.join(process.cwd(), 'app/components/workspace', file), 'utf8')).join('\n');
const canonical = fs.readFileSync(path.join(process.cwd(), 'lib/quotes/canonicalQuote.ts'), 'utf8');

describe('CX carrier Exchange Quote state parity', () => {
  it('exposes the exact CX-live four visible quote buckets while grouping terminal lifecycle states', () => {
    expect(source).toContain("type QuoteStateView = 'received' | 'archived' | 'submitted' | 'unsuccessful'");
    expect(source).toContain('tabs={companyAdmin ? ADMIN_TABS : STAFF_TABS}');
    for (const label of ['Received', 'Archived', 'Submitted', 'Unsuccessful']) expect(source).toContain(`label: '${label}'`);
    expect(source).not.toContain("'Accepted / Won'");
    expect(source).toContain("['archived', 'accepted'].includes(stage)");
    expect(source).toContain("['unsuccessful', 'withdrawn', 'expired'].includes(stage)");
  });

  it('derives Archive from canonical stage metadata without inventing a database status', () => {
    expect(source).toContain("['archived', 'accepted'].includes(stage)");
    expect(source).toContain("'archive_bidder'");
    expect(canonical).toContain("quote.bidder_archived_at");
    expect(source).not.toContain("bid.status === 'archived'");
  });

  it('keeps legitimate active-quote cancellation available using CX wording', () => {
    expect(source).toContain("const ACTIVE = ['submitted', 'viewed', 'shortlisted']");
    expect(source).toContain('const canCancel = ACTIVE.includes(stage)');
    expect(source).toContain('Cancel Quote');
    expect(source).toContain('withdrawQuote(id)');
  });

  it('renders the original Hercules quote register with the quoted load detail', () => {
    expect(source).toContain('<HerculesExchangeQuotes');
    for (const label of ['Service', 'Collection', 'Delivery', 'Member', 'Load notes', 'View Details']) expect(source).toContain(label);
    const register = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/exchange-quotes.tsx'), 'utf8');
    for (const element of ['<PageHeader', '<KpiCard', '<TableToolbar', '<DataTable', 'My quote', 'vs budget']) expect(register).toContain(element);
  });
});

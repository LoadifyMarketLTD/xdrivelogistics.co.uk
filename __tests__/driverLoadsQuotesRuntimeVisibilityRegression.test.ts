import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('Driver Loads / Quotes runtime visibility regressions', () => {
  const loads = read('app/driver/loads/page.tsx');
  const quotes = read('app/driver/quotes/page.tsx');
  const modal = read('app/driver/_components/MarketplaceQuoteModal.tsx');
  const jobs = read('app/driver/jobs/page.tsx');

  it('shows load notes and requirements only for expanded loads', () => {
    expect(loads).toContain('<HerculesMarketplace');
    expect(loads).toContain("'Load Notes'");
    expect(loads).toContain("'Requirements'");
    expect(loads).toContain('{expanded && <dl');
    expect(loads).toContain('<MarketplaceQuoteModal');
  });

  it('keeps quote history on the Hercules quote register', () => {
    expect(quotes).toContain('<HerculesQuoteRegister');
    expect(quotes).not.toContain('PR807');
  });

  it('allows a withdrawn quote to become actionable again', () => {
    expect(loads).toContain("load.myBid?.status && load.myBid.status !== 'withdrawn'");
    expect(loads).toContain('!quoted && <Button');
    expect(loads).toContain("selectedQuoteLoad.myBid.status !== 'withdrawn'");
    expect(loads).toContain('bidLoadId && !quoteReadOnly');
  });

  it('scopes the marketplace quote modal so expanded My Jobs actions stay inline', () => {
    expect(loads).toContain('<MarketplaceQuoteModal');
    expect(modal).toContain('if (!target) return null');
    expect(modal).toContain('<MarketplaceQuoteNowDialog');
    expect(jobs).not.toContain('xd-driver-quote-fullscreen');
    expect(jobs).toContain('<DataTable rows={filteredJobs}');
    expect(jobs).toContain('renderExpandedRow={job=>expandedJobIds.has(job.id)');
    expect(jobs).toContain('onClick={() => openBooking(job)}');
    expect(jobs).not.toContain('MarketplaceQuoteModal');
    expect(jobs).not.toContain('driver-inline-quote--marketplace');
  });
});

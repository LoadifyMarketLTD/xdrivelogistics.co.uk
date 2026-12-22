import fs from 'node:fs';
import path from 'node:path';

describe('Customer canonical dashboard convergence contract', () => {
  const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

  it('keeps customer decision signals ahead', () => {
    const source = read('app/customer/CustomerDashboardHome.tsx');
    expect(source.indexOf('<ShipperDashboard')).toBeGreaterThan(-1);
    expect(source.indexOf('<ShipperDashboard')).toBeLessThan(source.indexOf('title="Transport register"'));
    expect(source).toContain('quoteCount={bookingOfferError?null:metricState(bidsDataset,metrics.submittedQuotes.length)}');
    expect(source).toContain('Quotes to Review');
    expect(source).toContain('Delivery exceptions');
    expect(source).toContain('Outstanding Invoices');
  });

  it('uses truthful canonical customer metrics and POD evidence signals', () => {
    const source = read('app/customer/CustomerDashboardHome.tsx');
    expect(source).toContain('metricState(jobsDataset');
    expect(source).toContain('metricState(bidsDataset');
    expect(source).toContain("invoicesDataset.availability !== 'available'");
    expect(source).toContain('invoicesDataset.partialData || invoicesDataset.limitedData');
    expect(source).toContain('metrics.documentAlertJobs.length');
    expect(source).toContain("stage === 'completed' && job.pod_generated !== true");
    expect(source).toContain('broker_pod_review_status');
    expect(source).not.toContain('CUS-201');
  });
  it('keeps the measured customer control column and dense table contract', () => {
    const source = read('app/customer/CustomerDashboardHome.tsx');
    const css = read('app/customer/customer-dashboard.css');
    const baseline = read('app/components/workspace/workspace-measured-cx-baseline.css');
    // Customer statistics and table geometry are owned by shared primitives.
    expect(css).not.toContain('.customer-owner-stat-grid');
    expect(source).toContain('<ShipperDashboard');
    expect(css).toContain('min-height: var(--ws-operational-row-min-h, 52px);');
    expect(css).not.toMatch(/grid-template-columns:\s*(?:165|185|220)px\s+minmax\(0,\s*1fr\)/);
    expect(baseline).toContain('.xdrive-workspace-measured:not(:has([data-hercules-original-sidebar-shell=true])) .workspace-board-layout');
    expect(baseline).toContain('grid-template-columns: var(--ws-filter-rail-w) minmax(0, 1fr) !important;');
    expect(baseline).toContain('.xdrive-workspace-measured:not(:has([data-hercules-original-sidebar-shell=true])) thead th {');
    expect(baseline).toContain('height: var(--ws-table-head-h) !important;');
    expect(baseline).toContain('font-size: var(--ws-font-body) !important;');
    expect(baseline).toContain('--ws-operational-row-min-h: 52px');
    expect(baseline).toContain('--ws-filter-rail-w: 165px');
    expect(baseline).toContain('--ws-table-row-h: 42px');
  });
});

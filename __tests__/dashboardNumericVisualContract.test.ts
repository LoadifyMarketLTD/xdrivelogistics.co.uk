import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('dashboard numeric visual contract', () => {
  it('keeps dashboard titles at 20px or larger and 600 weight on the Hercules header', () => {
    const primitive = readFileSync(join(process.cwd(), 'app/components/workspace/DashboardHomePrimitives.tsx'), 'utf8');
    const header = readFileSync(join(process.cwd(), 'app/components/workspace/hercules/page-header.tsx'), 'utf8');
    expect(primitive).toContain("import PageHeader from './hercules/page-header'");
    expect(primitive).toContain('<PageHeader eyebrow={eyebrow} title={title}');
    // Tailwind text-xl is 20px and font-semibold is 600.
    expect(header).toMatch(/<h1 className="text-xl font-semibold[^"]*">\{title\}<\/h1>/);
  });

  it('reflows Carrier signals in the same two-column dashboard family as Owner Driver', () => {
    const component = readFileSync(
      join(process.cwd(), 'app/components/workspace/CarrierOperationsDashboardHome.tsx'),
      'utf8',
    );
    const baseline = readFileSync(
      join(process.cwd(), 'app/components/workspace/workspace-measured-cx-baseline.css'),
      'utf8',
    );

    expect(component).toContain('carrier-cx-dashboard-grid carrier-owner-parity-grid xdrive-owner-dashboard-grid');
    expect(component).toContain('carrier-cx-stat-grid');
    expect(component).not.toContain("minWidth: '780px'");
    expect(baseline).toContain('.xdrive-owner-dashboard-grid .xdrive-operational-dashboard-signals');
    expect(baseline).toContain('grid-template-columns: repeat(2, minmax(0, 1fr)) !important');
    expect(baseline).toContain('--ws-dashboard-stat-h: 106px;');
    expect(baseline).toContain('[aria-pressed="true"]');
  });
});

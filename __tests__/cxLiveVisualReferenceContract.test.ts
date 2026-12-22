import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dashboard = fs.readFileSync(path.join(root, 'app/driver/page.tsx'), 'utf8');
const shellCss = fs.readFileSync(path.join(root, 'app/components/workspace/top-workspace-shell.css'), 'utf8');
const baselineCss = fs.readFileSync(path.join(root, 'app/components/workspace/workspace-measured-cx-baseline.css'), 'utf8');

describe('Courier Exchange live canonical visual reference', () => {
  it('keeps the Owner Driver commercial sections on the Hercules dashboard', () => {
    const owner = fs.readFileSync(path.join(root, 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx'), 'utf8');
    for (const title of ['Reports & statistics', 'Accounts payable', 'Latest bookings', 'My jobs']) expect(owner).toContain(`title="${title}"`);
    expect(owner).toContain('to="/driver/reports"');
    expect(owner).toContain('Feedback received (90 days)');
    expect(owner).toContain('Feedback given (90 days)');
    expect(dashboard).toContain('aria-label="Income period"');
    expect(dashboard).toContain('/api/driver/dashboard/commercial-summary');
    expect(dashboard).not.toContain('Owner Driver business desk');
    expect(dashboard).not.toContain('Invoice readiness');
    expect(dashboard).not.toContain('Return capacity');
  });

  it('preserves the canonical shared CX navbar geometry without a Driver-only shell override', () => {
    expect(shellCss).toContain('.xdrive-operational-top-workspace .top-workspace-nav__item');
    expect(shellCss).not.toContain('CANONICAL DRIVER WORKSPACE SHELL');
    expect(baselineCss).toContain('--ws-nav-h: 42px');
    expect(baselineCss).toContain('--ws-filter-rail-w: 165px');
    expect(baselineCss).toContain('--ws-font-body: 12px');
    expect(baselineCss).toContain('font-family: "HK Nova", Arial, sans-serif');
    expect(shellCss).toContain('height: 42px !important;');
    expect(shellCss).toContain('padding: 0 13px !important;');
    expect(shellCss).toContain('font-size: 13px !important;');
    expect(shellCss).toContain('font-weight: 600 !important;');
    expect(shellCss).toContain('box-shadow: inset 0 -2px 0 #1d57d8 !important;');
  });

  it('keeps all operational workspaces on the same measured Courier Exchange live baseline without role-specific visual drift', () => {
    expect(baselineCss).toContain('.xdrive-workspace-measured:not(:has([data-hercules-original-sidebar-shell=true])) .xdrive-dashboard-home-header');
    expect(baselineCss).toContain('.xdrive-workspace-measured:not(:has([data-hercules-original-sidebar-shell=true])) .xdrive-operational-card__header');
    expect(baselineCss).toContain('min-height: var(--ws-panel-head-h) !important');
    expect(baselineCss).toContain('--ws-filter-rail-w: 165px');
    expect(fs.existsSync(path.join(root, 'app/components/workspace/non-driver-owner-reference.css'))).toBe(false);
  });
});

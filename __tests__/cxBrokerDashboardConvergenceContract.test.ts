import fs from 'node:fs';
import path from 'node:path';

describe('Broker dashboard convergence contract', () => {
  const source = fs.readFileSync(path.join(process.cwd(), 'app/broker/BrokerDashboardHome.tsx'), 'utf8');
  const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');

  it('is action-first and avoids dense duplicate dashboard modules', () => {
    for (const marker of ['Needs your attention','Current transport','Commercial & Finance']) {
      expect(source).toContain(marker);
    }
    expect(source).not.toContain('<OperationalToolbar>');
    expect(source).not.toContain('<ExchangeKpiStrip>');
    expect(source).not.toContain('Quote decisions requiring action');
    expect(source).not.toContain('Live carrier execution');
    expect(source).not.toContain('Quick actions');
  });

  it('uses the Hercules shipper KPI cards and keeps data warnings above them', () => {
    const shipper = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/shipper.tsx'), 'utf8');
    expect(source).toContain('<ShipperDashboard broker');
    expect(source.indexOf('Quote decision data incomplete or unavailable.')).toBeGreaterThan(-1);
    expect(source.indexOf('Quote decision data incomplete or unavailable.')).toBeLessThan(source.indexOf('<ShipperDashboard'));
    expect(shipper.indexOf('{data.error&&<Alert variant="destructive">')).toBeGreaterThan(-1);
    expect(shipper.indexOf('{data.error&&<Alert variant="destructive">')).toBeLessThan(shipper.indexOf('<KpiCard'));
    expect(source).not.toContain('master5301.masterGrid');
    expect(source).not.toContain('broker-clean-kpis');
  });

  it('keeps broker-only commercial context separate from shared execution', () => {
    expect(source).toContain('Customer revenue minus carrier cost');
    expect(source).toContain('Awaiting customer payment');
    expect(source).toContain('Carrier costs');
    expect(source).toContain('Margin');
  });

  it('preserves operational routes', () => {
    for (const route of ['/broker/bids','/broker/enquiries','/broker/pod-review','/broker/finance','/broker/margins','/broker/jobs']) {
      expect(source + shell).toContain(route);
    }
    expect(source).not.toContain("router.push('/broker/post-load')");
  });
});

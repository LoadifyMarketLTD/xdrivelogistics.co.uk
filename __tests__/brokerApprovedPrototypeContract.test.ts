import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Broker cleaned workspace contract', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const roles = read('lib/workspaceRole.ts');
  const dashboard = read('app/broker/BrokerDashboardHome.tsx');

  it('exposes the complete Broker workflow navigation', () => {
    for (const label of ['Broker Dashboard','Action Centre','Enquiries','Customers','Customer Loads','Carrier Quotes','Margin / Profit','Active Jobs','Diary','POD Review','Disputes','Messages','Event Log','Directory','Finance','Customer Invoices','Carrier Costs','Team','Settings']) {
      expect(shell).toContain(`label: '${label}'`);
    }
    expect(roles).toContain("primaryAction: { label: 'Post Load', href: '/broker/post-load', capability: 'loads.create' }");
    expect(shell).not.toContain("id: 'broker-post-load'");
    expect(shell).toContain("if (role === 'broker' || role === 'customer') {");
    expect(shell).toContain("filterWorkspaceNavByAccess(role === 'broker' ? composeBrokerPrototypeNav() : composeCustomerPrototypeNav(), role, user)");
    expect(shell).toContain('const accessibleBase = filterWorkspaceNavByAccess(base, role, user)');
    expect(shell).toContain('return mergeCanonicalNavFallback(preferred, accessibleBase)');
  });

  it('shows the primary Broker signals through the Hercules shipper dashboard', () => {
    // The Hercules shipper dashboard owns the KPI cards; the page supplies the figures.
    const shipper = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/shipper.tsx');
    expect(dashboard).toContain('<ShipperDashboard broker data={data}');
    expect(dashboard).toContain('marginValue={metricState(invoicesDataset,metrics.grossMargin)}');
    for (const label of ['Loads posted','Quotes to review','Active shipments','Gross margin']) expect(shipper).toContain(`label="${label}"`);
    expect(dashboard).toContain('Needs your attention');
    expect(dashboard).toContain('title="Transport register"');
    expect(dashboard).not.toContain('Search & filters');
    expect(dashboard).not.toContain('Operational action queue');
    expect(dashboard).not.toContain('Commercial exposure');
  });

  it('keeps broker commercial and execution workflows connected', () => {
    expect(roles).toContain("href: '/broker/post-load'");
    for (const href of ['/broker/enquiries','/broker/bids','/broker/jobs','/broker/pod-review','/broker/customer-invoices','/broker/carrier-costs','/broker/margins']) {
      expect(dashboard + shell).toContain(href);
    }
    expect(dashboard).not.toContain("router.push('/broker/post-load')");
  });

  it('mirrors the same driver lifecycle in Broker language', () => {
    expect(dashboard).toContain('workspaceJobOperationalLabel(job)');
    expect(dashboard).toContain('workspaceJobPresentationStatus');
    expect(dashboard).toContain('classifyWorkspaceJobStage');
  });
});

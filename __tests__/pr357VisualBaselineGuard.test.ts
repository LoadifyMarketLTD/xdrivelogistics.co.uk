import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const topShell = read('app/components/workspace/useWorkspaceBinding.ts');
const driverNav = read('lib/workspaceRole.ts');
const driverDashboard = read('app/driver/page.tsx');
const customerDashboard = read('app/customer/CustomerDashboardHome.tsx');
const carrierDashboard = read('app/components/workspace/hercules/company-owner-reporting.tsx');
const brokerDashboard = read('app/broker/BrokerDashboardHome.tsx');

describe('PR #357 approved visual baseline', () => {
  it('uses the actual Original 4179 sidebar with separate topbar and content, not the retired PR357 row',()=>{
    const shell=read('app/components/workspace/hercules/workspace-shell.tsx');
    expect(shell).toContain('<SidebarProvider');
    expect(shell).toContain('data-hercules-original-sidebar-shell');
    const rendered= shell.slice(shell.indexOf('<SidebarProvider data-hercules-shell'));
    const sidebar=rendered.indexOf('<AppSidebar groups=');
    const topbar=rendered.indexOf('<TopBar {...p}');
    const content=rendered.indexOf('<div data-hercules-workspace-content');
    expect(sidebar).toBeGreaterThan(0);
    expect(topbar).toBeGreaterThan(sidebar);
    expect(content).toBeGreaterThan(topbar);
    expect(shell).toContain('const authorized = p.ready ? p.groups : []');
    expect(topShell).not.toContain('top-workspace-nav top-workspace-nav--primary');
  });

  it('keeps Driver navigation aligned to the approved full prototype order', () => {
    for (const item of [
      "label: 'Today', href: '/driver'",
      "label: 'My Jobs', href: '/driver/jobs'",
      "label: 'Diary', href: '/driver/history'",
      "label: 'Availability', href: '/driver/availability'",
      "label: 'Vehicle', href: '/driver/vehicles'",
      "label: 'Directory', href: '/driver/directory'",
      "label: 'Return Journeys', href: '/driver/returns'",
      "label: 'Loads', href: '/driver/loads'",
      "label: 'Quotes', href: '/driver/quotes'",
      "label: 'Won Work', href: '/driver/won-work'",
      "label: 'Auto-match & Alerts', href: '/driver/load-alerts'",
      "label: 'Tracking', href: '/driver/freight-vision'",
      "label: 'Invoices', href: '/driver/finance'",
      "label: 'Drivers & Staff', href: '/driver/drivers-vehicles'",
    ]) expect(driverNav).toContain(item);
    expect(driverNav).toContain('label: "Who\'s Nearby"');
  });

  it('keeps both role-specific Original Driver dashboards and real assignment/readiness actions',()=>{
    expect(driverDashboard).toContain('<HerculesDriverDashboard');
    expect(driverDashboard).toContain('<HerculesOwnerDriverDashboard');
    expect(driverDashboard).toContain('onClick={()=>void runCurrentAction()}');
    expect(driverDashboard).toContain('currentAction={currentJob&&currentAction');
    expect(driverDashboard).toContain('upcomingJobs={upcomingJobs}');
    const driver=read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver.tsx');
    const owner=read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx');
    expect(driver).toContain('Driver readiness');expect(driver).toContain('Current job');expect(driver).toContain('Upcoming');
    expect(owner).toContain('Active and upcoming bookings');expect(owner).toContain('Submitted quotes');expect(owner).toContain('Unavailable');
    expect(driverDashboard).not.toContain('driver-prototype-dashboard');
  });
  it('keeps Customer transport-control dashboard on Original shipper data, actions and unknown states',()=>{
    expect(customerDashboard).toContain('<ShipperDashboard broker={false} data={data}');
    expect(customerDashboard).toContain('Needs your attention');
    expect(customerDashboard).toContain('title="Transport register"');
    expect(customerDashboard).toContain('Outstanding Invoices');
    expect(customerDashboard).toContain('Attention data unavailable');
    const shipper=read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/shipper.tsx');
    expect(shipper).toContain('<KpiCard label="Loads posted"');
    expect(shipper).toContain('<Panel title="Quotes awaiting your decision"');
    expect(shipper).toContain('<Panel title="Active shipments"');
  });
  it('keeps Carrier/Admin and Broker operational control surfaces on Original panels',()=>{
    expect(carrierDashboard).toContain('<Panel title="Reports"');
    expect(carrierDashboard).toContain('Latest Bookings');
    expect(carrierDashboard).toContain('Compliance - Manage Your Suppliers');
    expect(carrierDashboard).not.toContain('Operational workboard');
    expect(brokerDashboard).toContain('<ShipperDashboard broker data={data}');
    expect(brokerDashboard).toContain('title="Reports"');
    expect(brokerDashboard).toContain('Needs your attention');
    expect(brokerDashboard).toContain('Transport register');
    expect(brokerDashboard).toContain('Commercial & Finance');
    expect(brokerDashboard).toContain('Attention data unavailable');
  });

});
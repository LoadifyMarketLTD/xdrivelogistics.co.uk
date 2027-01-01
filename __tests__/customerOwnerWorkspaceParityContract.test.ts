import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Customer and Owner Driver workspace structure parity', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const sidebar = read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
  const workspaceShell = read('app/components/workspace/hercules/workspace-shell.tsx');
  const customerDashboard = read('app/customer/CustomerDashboardHome.tsx');
  const ownerDashboard = read('app/driver/page.tsx');
  const settings = read('app/components/workspace/RoleSettingsWorkspace.tsx');

  it('keeps Customer primary navigation role-specific while curating More like Owner Driver', () => {
    const customer = shell.slice(shell.indexOf('function composeCustomerPrimaryNav'), shell.indexOf('function composeBrokerPrimaryNav'));
    for (const primary of [
      "['customer-dashboard-primary', 'Dashboard', '/customer']",
      "['customer-action-centre-primary', 'Action Centre', '/customer/action-centre']",
      "['customer-loads-primary', 'Loads', '/customer/loads']",
      "['customer-quotes-primary', 'Quotes', '/customer/quotes']",
      "['customer-bookings-primary', 'Bookings', '/customer/bookings']",
      "['customer-diary-primary', 'Diary', '/customer/diary']",
      "['customer-tracking-primary', 'Tracking', '/customer/tracking']",
      "['customer-directory-primary', 'Directory', '/customer/network/directory']",
      "['customer-settings-primary', 'Settings', '/customer/settings']",
    ]) expect(customer).toContain(primary);

    expect(customer).toContain("], 'customer-more', 'More', [");
    for (const href of [
      '/customer/deliveries',
      '/customer/documents',
      '/customer/updates',
      '/customer/messages',
      '/customer/disputes',
      '/customer/event-log',
      '/customer/invoices',
      '/customer/team',
    ]) expect(shell).toContain(`href: '${href}'`);
    const customerMore = customer.slice(customer.indexOf("], 'customer-more', 'More', ["));
    expect(customerMore).not.toContain("'/customer/settings'");
    expect(customerMore).not.toContain("'/customer/action-centre'");
    expect(customerMore).not.toContain("'/customer/bookings'");
    expect(shell).toContain("label: 'Companies', href: '/customer/network'");
  });

  it('promotes the core Customer lifecycle through the original sidebar and preserves permission-filtered canonical fallbacks', () => {
    const customer = shell.slice(shell.indexOf('function composeCustomerPrototypeNav'), shell.indexOf('export type WorkspaceBindingOptions'));
    for (const href of ['/customer/loads', '/customer/quotes', '/customer/diary', '/customer/tracking', '/customer/network', '/customer/action-centre', '/customer/bookings']) expect(customer).toContain(href);
    expect(shell).toContain("filterWorkspaceNavByAccess(role === 'broker' ? composeBrokerPrototypeNav() : composeCustomerPrototypeNav(), role, user)");
    expect(shell).toContain('mergeCanonicalNavFallback(preferred, accessibleBase)');
    expect(workspaceShell).toContain('<AppSidebar groups={nav}');
    expect(sidebar).toContain('SidebarContent');
    expect(sidebar).toContain('group.items.map');
    expect(sidebar).toContain('href={routeFor(item.href)}');
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
  });

  it('keeps the shared Settings sidebar consistent while preserving role-scoped routes', () => {
    expect(settings).toContain("routes.documents && role !== 'customer'");
    expect(settings).toContain("routes.audit ? [{ label: 'Audit / Event Log'");
    expect(settings).toContain("routes.team ? [{ label: 'Users & Permissions'");
    expect(settings).toContain("routes.notifications ? [{ label: 'Notifications'");
    expect(settings).toContain("{ label: 'Company Settings'");
    expect(settings).toContain("{ label: 'Security'");
  });

  it('keeps Customer reports, register filters and Messenger on the Hercules dashboard', () => {
    // Hercules replaces the 5301 grid; the register filters and Messenger entry remain.
    expect(customerDashboard).toContain('<ShipperDashboard broker={false}');
    expect(ownerDashboard).toContain('<HerculesOwnerDriverDashboard');
    for (const legacy of ['data-master-dashboard="5301"', 'master5301.masterGrid', 'xdrive-owner-dashboard-grid']) {
      expect(customerDashboard).not.toContain(legacy);
      expect(ownerDashboard).not.toContain(legacy);
    }
    expect(customerDashboard).toContain('title="Reports"');
    expect(customerDashboard).toContain('aria-label="Carrier / member"');
    expect(customerDashboard).toContain('aria-label="Load ID / Ref"');
    expect(customerDashboard).toContain('Freight Messenger');
  });

  it('adds CX-style finance, supplier and support control-desk sections without inventing unavailable KPIs', () => {
    expect(customerDashboard).toContain('Ready to invoice');
    expect(customerDashboard).toContain('Awaiting payment');
    expect(customerDashboard).toContain('Overdue invoices');
    expect(customerDashboard).toContain('Paid invoices');
    expect(customerDashboard).toContain('Supplier performance');
    expect(customerDashboard).toContain('News & Support');
    expect(customerDashboard).toContain('POD complete');
    expect(customerDashboard).toContain('Invoice awaiting payment');
    expect(customerDashboard).toContain('Last update:');
    expect(customerDashboard).not.toContain('on-time %');
    expect(customerDashboard).not.toContain('tracked %');
  });
  it('surfaces pending carrier acceptance consistently instead of reporting Driver Assigned too early', () => {
    expect(customerDashboard).toContain("fetch('/api/customer/booking-offers'");
    expect(customerDashboard).toContain('Awaiting Carrier Acceptance');
    expect(customerDashboard).toContain('Awaiting carrier acceptance');
    expect(customerDashboard).toContain('tone={pendingOffer?"warning":originalJobTone(job)}');
    expect(customerDashboard).toContain("router.push('/customer/quotes?status=pending_acceptance')");
  });

  it('renders the active Customer job detail via the authorised original shared booking panel', () => {
    const customerJobs = read('app/customer/jobs/[id]/page.tsx');
    const bookingPanel = read('app/components/workspace/CompanyJobSheetPanel.tsx');
    expect(customerJobs).toContain('<CompanyJobSheetPanel jobId={job.id} mode="customer"/>');
    expect(bookingPanel).toContain('function DetailGrid');
    expect(bookingPanel).toContain('grid gap-3 sm:grid-cols-2 lg:grid-cols-3');
    expect(bookingPanel).toContain('<Detail label="Pickup" value={formatExecutionAddress(sheet.route.pickup.address');
    expect(bookingPanel).toContain('<Detail label="Transport status"');
    expect(bookingPanel).toContain('<Detail label="Current status"');
    expect(customerJobs).not.toContain("gridTemplateColumns:'150px 1fr'");
  });

  it('keeps Owner Driver frequent work routes and scopes in the shared original sidebar', () => {
    const ownerNav = shell.slice(shell.indexOf("['owner-driver-dashboard-primary'"),shell.indexOf("], 'owner-driver-more'"));
    for(const href of ['/driver/jobs','/driver/history','/driver/loads','/driver/quotes','/driver/settings','/driver/directory']) expect(ownerNav).toContain(href);
    expect(shell).toContain("role === 'owner_driver'");
    expect(shell).toContain('const accessibleBase = filterWorkspaceNavByAccess(base, role, user)');
    expect(sidebar).toContain('href={routeFor(item.href)}');
    expect(sidebar).toContain('data-hercules-original-sidebar');
  });
});
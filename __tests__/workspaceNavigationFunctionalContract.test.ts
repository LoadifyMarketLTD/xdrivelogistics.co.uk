import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Unified workspace navbar contract', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const workspaceRole = read('lib/workspaceRole.ts');



  it('uses role composers without coupling Super Admin to the operational shell', () => {
    for (const composer of [
      'composeCustomerPrimaryNav',
      'composeBrokerPrimaryNav',
      'composeDriverPrimaryNav',
      'composeCarrierPrimaryNav',
      'composeFleetPrimaryNav',
      'composeDispatcherPrimaryNav',
    ]) expect(shell).toContain(composer);
    expect(shell).not.toContain('/super-admin');
  });

  it('keeps More curated and prevents automatic leftover-route injection', () => {
    expect(shell).toContain("moreLabel = 'More'");
    const generic = shell.slice(shell.indexOf('export function composeRolePrimaryNav'), shell.indexOf('export function composeCustomerPrimaryNav'));
    expect(generic).not.toContain('for (const [href, item] of items)');
    const carrier = shell.slice(shell.indexOf('export function composeCarrierPrimaryNav'), shell.indexOf('export function composeFleetPrimaryNav'));
    const fleet = shell.slice(shell.indexOf('export function composeFleetPrimaryNav'), shell.indexOf('type PrimaryNavEntry'));
    expect(carrier).not.toContain('const represented = new Set');
    expect(fleet).not.toContain('const represented = new Set');
  });

  it('keeps Settings primary where the role has settings authority', () => {
    for (const marker of [
      "['carrier-settings', 'Settings', '/admin/settings']",
      "['broker-settings-primary', 'Settings', '/broker/settings']",
      "['customer-settings-primary', 'Settings', '/customer/settings']",
      "['driver-settings-primary', 'Settings', '/driver/settings']",
      "['owner-driver-settings-primary', 'Settings', '/driver/settings']",
      "['dispatcher-settings-primary', 'Settings', '/admin/settings']",
    ]) expect(shell).toContain(marker);
    expect(workspaceRole).toContain("capability: 'settings.manage'");
    for (const [role, next] of [['finance', 'compliance'], ['compliance', null]] as const) {
      const start = workspaceRole.indexOf(`role: '${role}', label:`);
      expect(start).toBeGreaterThanOrEqual(0);
      const end = next ? workspaceRole.indexOf(`role: '${next}', label:`, start) : workspaceRole.indexOf('\n  },', start);
      expect(end).toBeGreaterThan(start);
      expect(workspaceRole.slice(start, end)).toContain("href: '/admin/settings'");
    }
    expect(shell).toContain('getVisibleWorkspaceNav(role)');
    expect(shell).toContain('filterWorkspaceNavByAccess(base, role, user)');
    expect(shell).toContain('return accessibleBase;');
  });

  it('keeps Customer frequent work primary and secondary lifecycle tools in More', () => {
    for (const marker of [
      "customer-dashboard-primary', 'Dashboard', '/customer'",
      "customer-action-centre-primary', 'Action Centre', '/customer/action-centre'",
      "customer-loads-primary', 'Loads', '/customer/loads'",
      "customer-quotes-primary', 'Quotes', '/customer/quotes'",
      "customer-bookings-primary', 'Bookings', '/customer/bookings'",
      "customer-diary-primary', 'Diary', '/customer/diary'",
      "customer-tracking-primary', 'Tracking', '/customer/tracking'",
      "customer-directory-primary', 'Directory', '/customer/network/directory'",
      "customer-settings-primary', 'Settings', '/customer/settings'",
    ]) expect(shell).toContain(marker);
    expect(shell).not.toContain("customer-post-load-primary");
  });

  it('keeps Dispatcher focused on active operations rather than Carrier/Fleet browsing modules', () => {
    for (const marker of [
      "dispatcher-dashboard-primary', 'Dashboard', '/admin'",
      "dispatcher-diary-primary', 'Diary', '/admin/diary'",
      "dispatcher-unallocated-primary', 'Unallocated', '/admin/fleet/assignments'",
      "dispatcher-active-jobs-primary', 'Active Jobs', '/admin/fleet/active-jobs'",
      "dispatcher-collections-primary', 'Collections', '/admin/collections'",
      "dispatcher-deliveries-primary', 'Deliveries', '/admin/deliveries'",
      "dispatcher-positions-primary', 'Live Positions', '/admin/fleet/positions'",
      "dispatcher-drivers-vehicles-primary', 'Drivers & Vehicles', '/admin/fleet/resources'",
      "dispatcher-settings-primary', 'Settings', '/admin/settings'",
    ]) expect(shell).toContain(marker);
  });

  it('keeps Owner Driver Settings primary and fleet detail routes inside My Fleet', () => {
    const owner = shell.slice(
      shell.indexOf("return composeRolePrimaryNav(groups, [", shell.indexOf('if (!ownerDriver)') + 1),
      shell.indexOf('export function composeDispatcherPrimaryNav'),
    );
    expect(owner).toContain("['owner-driver-settings-primary', 'Settings', '/driver/settings']");
    const more = owner.slice(owner.indexOf("], 'owner-driver-more', 'More', ["));
    expect(more).not.toContain("'/driver/settings'");
    expect(more).not.toContain("'/driver/freight-vision'");
    expect(more).not.toContain("'/driver/drivers-vehicles'");

    const fleetNav = read('app/driver/_components/DriverFleetIntegratedNav.tsx');
    expect(fleetNav).toContain("'/driver/vehicles'");
    expect(fleetNav).toContain("'/driver/drivers-vehicles'");
    expect(fleetNav).toContain("'/driver/freight-vision'");
  });

  it('does not render an interactive fallback-role navbar while auth role is unresolved', () => {
    expect(shell).toContain('isLoading: authLoading');
    expect(shell).toContain('const workspaceRoleReady = Boolean(');
    expect(shell).toContain('if (!workspaceRoleReady) return []');
    const original=read('app/components/workspace/hercules/workspace-shell.tsx');
    expect(original).toContain("data-role-ready={p.ready ? 'true' : 'false'}");
    expect(original).toContain('const authorized = p.ready ? p.groups : []');
    expect(original).toContain('actions={p.ready ? p.actions : []}');
    expect(original).toContain('alertsHref={p.ready ? p.alertsHref : undefined}');
    expect(read('app/components/workspace/hercules/connected-workspace.tsx')).toContain('<HerculesWorkspaceShell {...shell}');
    expect(read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx')).toContain('aria-busy={!ready}');
    expect(shell).toContain('ready: workspaceRoleReady');
  });

  it('uses native Next links in the Hercules sidebar', () => {
    const sidebar = read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
    expect(sidebar).toContain('href={routeFor(item.href)}');
    expect(sidebar).toContain('prefetch={false}');
  });

});

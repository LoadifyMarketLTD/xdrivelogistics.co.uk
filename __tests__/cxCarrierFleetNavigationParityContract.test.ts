import fs from 'node:fs';
import path from 'node:path';
import { isCapabilityAllowedForPath, type RouteAccessContext } from '../lib/roleCapabilities';
import { getVisibleWorkspaceNav } from '../lib/workspaceRole';
import { herculesRoleNav } from '../app/components/workspace/hercules/app-sidebar-navigation';

const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
const roles = fs.readFileSync(path.join(process.cwd(), 'lib/workspaceRole.ts'), 'utf8');

describe('CX-close carrier and fleet top navigation', () => {
  it('keeps the carrier primary navigation in the exact CX operating sequence', () => {
    const carrierStart = shell.indexOf("const direct: Array<[string, string, string]> = [");
    const carrierEnd = shell.indexOf("];", carrierStart);
    const carrierDirect = shell.slice(carrierStart, carrierEnd);
    const sequence = [
      "['carrier-dashboard', 'Dashboard', '/admin']",
      "['carrier-directory', 'Directory', '/admin/marketplace/directory']",
      "['carrier-live-availability', 'Live Availability', '/admin/live-availability']",
      "['carrier-my-fleet', 'My Fleet', '/admin/fleet/vehicles']",
      "['carrier-return-journeys', 'Return Journeys', '/admin/fleet/returns']",
      "['carrier-loads', 'Loads', '/admin/marketplace']",
      "['carrier-quotes', 'Quotes', '/admin/exchange']",
      "['carrier-diary', 'Diary', '/admin/diary']",
      "['carrier-freight-vision', 'Freight Vision', '/admin/freight-vision']",
      "['carrier-drivers-vehicles', 'Drivers & Vehicles', '/admin/fleet/resources']",
      "['carrier-settings', 'Settings', '/admin/settings']",
    ];
    let cursor = -1;
    for (const item of sequence) {
      const next = carrierDirect.indexOf(item);
      expect(next).toBeGreaterThan(cursor);
      cursor = next;
    }
    expect(carrierDirect).not.toContain("'Finance'");
    expect(carrierDirect).not.toContain("'Drivers', '/admin/fleet/drivers'");
    expect(shell).toContain("label: 'More'");
  });

  it('keeps secondary XDrive modules reachable without duplicating hub-owned routes in More', () => {
    expect(shell).toContain("'/admin/invoices'");
    expect(shell).toContain("'/admin/jobs'");
    expect(shell).toContain("'/admin/documents'");
    expect(shell).toContain("'/admin/event-log'");
    expect(shell).toContain("'/admin/fleet/drivers'");
    expect(shell).toContain("'/admin/fleet/vehicles'");
    expect(shell).toContain("['carrier-settings', 'Settings', '/admin/settings']");
  });

  it('keeps Fleet My Fleet and Drivers & Vehicles as separate destinations and retains Action Centre', () => {
    expect(shell).toContain("['fleet-my-fleet', 'My Fleet', '/admin/fleet/vehicles']");
    expect(shell).toContain("['fleet-drivers-vehicles', 'Drivers & Vehicles', '/admin/fleet/resources']");
    const fleet = shell.slice(shell.indexOf('function composeFleetPrimaryNav'), shell.indexOf('type PrimaryNavEntry'));
    expect(fleet).toContain("id: 'action-centre', label: 'Action Centre', href: '/admin/action-centre'");
  });

  it('does not invent marketplace links for restricted fleet navigation or bypass the existing backend route scope', () => {
    const base = getVisibleWorkspaceNav('fleet_manager');
    const displayed = herculesRoleNav(base, '/admin/fleet').flatMap(group => group.items.map(item => item.href));
    expect(displayed).not.toContain('/admin/marketplace');
    expect(displayed).not.toContain('/admin/exchange');
    const active: RouteAccessContext = { workspaceRole: 'fleet_manager', membershipRole: 'fleet_manager', appAccess: true, accountStatus: 'active', companyStatus: 'active' };
    // Existing role capability remains exactly what the backend permits.
    expect(isCapabilityAllowedForPath('/admin/marketplace', 'company_admin', active)).toBe(true);
    expect(isCapabilityAllowedForPath('/admin/exchange', 'company_admin', active)).toBe(true);
    for (const href of ['/admin/marketplace', '/admin/exchange']) expect(isCapabilityAllowedForPath(href, 'company_admin', {...active, accountStatus: 'inactive'})).toBe(false);
    expect(shell).toContain('const accessibleBase = filterWorkspaceNavByAccess(base, role, user);');
    expect(shell).toContain('return accessibleBase;');
  });

  it('preserves capability gating for Driver and Vehicle links', () => {
    expect(shell).toContain("hasWorkspaceCapability(role, 'drivers.manage')");
    expect(shell).toContain("hasWorkspaceCapability(role, 'vehicles.manage')");
  });

  it('counts recipient inbox unread rows through the server-authoritative notification boundary', () => {
    expect(shell).toContain("/api/workspace/notifications?mode=count");
    expect(shell).not.toContain(".from('notifications')");
    expect(shell).not.toContain(".from('notification_events')");
  });

  it('does not couple operational navigation to Super Admin', () => {
    expect(shell).not.toContain("router.push('/super-admin')");
  });
});

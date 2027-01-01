import fs from 'node:fs';
import path from 'node:path';

const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
const roles = fs.readFileSync(path.join(process.cwd(), 'lib/workspaceRole.ts'), 'utf8');

describe('compact carrier navbar contract', () => {
  it('keeps only the useful carrier header actions visible', () => {
    expect(shell).toContain('showCarrierPostLoadAction');
    expect(shell).toContain('POST LOAD');
    const topbar=fs.readFileSync(path.join(process.cwd(),'app/components/workspace/hercules/original/components/console/top-bar.tsx'),'utf8');
    expect(shell).toContain('const notificationsHref = canOpenTopBarPath(notificationsRoute)');
    expect(shell).toContain('herculesMessageItem && canOpenTopBarPath(herculesMessageItem.href)');
    expect(topbar).toContain('aria-label="Account menu"');
    expect(topbar).toContain('onClick={p.onSignOut}');
    expect(topbar).toContain('Notifications');
    expect(shell).not.toContain('>Messages</button>');
  });

  it('removes redundant carrier header shortcuts', () => {
    expect(shell).not.toContain('showWorkspaceContext');
    expect(shell).not.toContain('carrierBookDirectHref');
    expect(shell).not.toContain('SharedContextControls navigation=');
    expect(shell).toContain('!CARRIER_NAV_ROLES.has(role)');
  });

  it('keeps distinct secondary carrier functions under More without duplicating hub-owned routes', () => {
    expect(shell).toContain("id: 'action-centre', label: 'Action Centre', href: '/admin/action-centre'");
    expect(shell).toContain("'/admin/bulk-import'");
    expect(shell).toContain("'/admin/invoices'");
    expect(shell).toContain('const carrierHubOwnedHrefs = new Set([');
    expect(shell).toContain("'/admin/won-work'");
    expect(shell).toContain("'/admin/fleet/drivers'");
    expect(shell).toContain("'/admin/fleet/vehicles'");
    expect(shell).toContain("'/admin/settings/billing'");
    expect(shell).not.toContain('...carrierHubOwnedHrefs');
    expect(roles).toContain("href: '/admin/settings/billing'");
    expect(shell).not.toContain("'/settings/billing'");
  });

  it('suppresses the duplicate Find Loads primary action for carrier roles', () => {
    expect(shell).toContain('!CARRIER_NAV_ROLES.has(role) &&');
    expect(shell).toContain('definition.primaryAction');
  });
});

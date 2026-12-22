import fs from 'node:fs';
import path from 'node:path';

const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
const driverAdapter = fs.readFileSync(path.join(process.cwd(), 'app/driver/_components/DriverTopWorkspaceShell.tsx'), 'utf8');
const settings = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/RoleSettingsWorkspace.tsx'), 'utf8');
const adminSettings = fs.readFileSync(path.join(process.cwd(), 'app/admin/settings/page.tsx'), 'utf8');

describe('role-adaptive workspace shell contract', () => {
  it('keeps one Post Load action for Customer and Broker instead of duplicating it inside nav menus', () => {
    for (const compose of ['composeBrokerPrimaryNav', 'composeCustomerPrimaryNav']) {
      const branch = shell.split(`return ${compose}(mergeCanonicalNavFallback(preferred, accessibleBase))`)[1];
      expect(branch.split('\n')[0]).toContain('item.href!==definition.primaryAction?.href');
    }
    expect(shell).toContain('primaryAction.label, href: primaryAction.href');
    expect(shell).toContain('definition.primaryAction');
  });

  it('exposes logout through the single shared operational shell', () => {
    expect(shell).toContain('onSignOut: () => void logout()');
    expect(driverAdapter).toContain("import ConnectedHerculesWorkspace from '../../components/workspace/hercules/connected-workspace'");
    expect(driverAdapter).toContain('return <ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>');
  });

  it('resolves Driver vs Owner Driver navigation inside the canonical shell', () => {
    expect(shell).toContain('const resolvedRole = forcedRole ?? resolveWorkspaceRole(user);');
    expect(shell).toContain('resolveWorkspaceSurfaceRole');
    expect(shell).toContain("if (role === 'owner_driver') return composeDriverPrimaryNav(accessibleBase, true);");
    expect(shell).toContain("if (role === 'driver') return composeDriverPrimaryNav(accessibleBase, false);");
  });

  it('maps settings to the actual workflow role instead of treating every admin user as fleet', () => {
    for (const role of ['carrier', 'fleet', 'dispatcher', 'finance', 'compliance', 'viewer']) {
      expect(adminSettings).toContain(`'${role}' as const`);
    }
    expect(settings).toContain("const companyProfileVisible = true;");
    expect(settings).toContain("billingRoles: readonly RoleMode[] = ['customer', 'broker', 'owner', 'carrier']");
  });
});

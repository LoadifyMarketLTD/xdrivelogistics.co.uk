import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { corporateNavigation } from '../app/corporate-customer/_components/navigation';
const read = (p: string) => readFileSync(p, 'utf8');
describe('Hercules original shell for protected extended workspaces', () => {
  it('mounts the original shared shell without the legacy Super Admin navigation shell and preserves its actual route definition', () => {
    const def = read('app/super-admin/_components/SuperAdminWorkspaceShell.tsx');
    const shell = read('app/super-admin/_components/SuperAdminHerculesShell.tsx');
    expect(def).toContain('<SuperAdminHerculesShell');
    expect(def).not.toContain('SuperAdminCardNavigationShell');
    expect(def).toContain("role: 'platform_owner'");
    expect(shell).toContain("user?.workspaceRole === 'platform_owner'");
    expect(shell).toContain('authorized ? definition.nav : []');
    expect(shell).not.toContain('preserveAuthorizedGroups');
    expect(shell).toContain("/super-admin/search?q=");
    expect(shell).toContain('xdrive-super-admin-refresh-live-data');
    expect(shell).toContain("'/super-admin/account'");
    expect(shell).toContain("'/auth/sign-out'");
    expect(read('app/super-admin/layout.tsx')).not.toContain('data-super-admin-visual="enterprise-v3"');
  });
  it('uses original shared shell for the existing corporate routes, verified account and no fake alerts', () => {
    const shell = read('app/corporate-customer/_components/CorporateShell.tsx');
    expect(shell).toContain('HerculesWorkspaceShell');
    expect(shell).not.toContain('preserveAuthorizedGroups');
    expect(shell).toContain('corporateNavigation');
    expect(shell).not.toContain('admin/_hercules/app-sidebar');
    expect(shell).not.toContain('hercules-original-scoped.css');
    expect(shell).not.toContain('alertsHref=');
    expect(corporateNavigation).toHaveLength(10);
    expect(corporateNavigation.every(([, href]) => href === '/corporate-customer' || href.startsWith('/corporate-customer/'))).toBe(true);
    for (const p of ['messages/page.tsx','quotes/page.tsx','request-quote/page.tsx','tracking/page.tsx','settings/page.tsx','_components/CommercialRegister.tsx']) {
      const page = read('app/corporate-customer/' + p);
      expect(page).toContain('corporateSession(');
      expect(page).toContain('account={email}');
    }
    expect(read('app/corporate-customer/page.tsx')).toContain('account={data.user.email}');
  });
  it('removes inactive legacy visual authority rather than layering it over original components', () => {
    const layout = read('app/super-admin/layout.tsx');
    const shell = read('app/super-admin/_components/SuperAdminHerculesShell.tsx');
    expect(layout).not.toMatch(/super-admin-(?:cx-typography|visual-contract)\.css/);
    expect(shell).not.toContain('super-admin-enterprise-root');
    for (const path of ['app/super-admin/super-admin-cx-typography.css','app/super-admin/super-admin-visual-contract.css','app/super-admin/_components/SuperAdminCardNavigationShell.tsx','app/super-admin/operations/control-centre/page.module.css','app/corporate-customer/_components/hercules-original-scoped.css','app/corporate-customer/_components/data-table.tsx']) expect(existsSync(path)).toBe(false);
    const cockpit = read('app/super-admin/operations/control-centre/page.tsx');
    expect(cockpit).toContain('original/components/page-container');
    expect(cockpit).toContain('original/components/status-badge');
    expect(cockpit).toContain("allowedRoles={['owner']}");
    expect(cockpit).toContain("fetch('/api/super-admin/operations-cockpit'");
    expect(cockpit).toContain('No governed assignment mutation');
    expect(read('app/super-admin/_components/ActionConfirmModal.tsx')).toContain('variant={danger ? "danger" : "default"}');
  });
});

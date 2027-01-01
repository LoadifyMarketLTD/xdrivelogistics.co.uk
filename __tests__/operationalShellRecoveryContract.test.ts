import fs from 'node:fs';
import path from 'node:path';
import {getVisibleWorkspaceNav} from '../lib/workspaceRole';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('operational shell and onboarding recovery contract', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const roles = read('lib/workspaceRole.ts');
  const driverLayout = read('app/driver/layout.tsx');
  const customer = read('app/customer/CustomerDashboardHome.tsx');
  const auth = read('app/components/AuthContext.tsx');
  const login = read('app/login/page.tsx');

  it('uses the canonical shell scope for Driver and Owner Driver', () => {
    expect(driverLayout).toContain("<ProtectedRoute allowedRoles={['driver', 'company_admin', 'company_staff']}>");
    expect(driverLayout).toContain('<MobileDriverWorkspaceRedirect><DriverMasterLayoutGate>{children}</DriverMasterLayoutGate></MobileDriverWorkspaceRedirect>');
    expect(driverLayout).not.toMatch(/xdrive-operational-top-workspace|xdrive-driver-workspace/);
    const original=read('app/components/workspace/hercules/workspace-shell.tsx');
    expect(original).toContain('data-workspace-role={p.role}');
    expect(original).toContain('data-hercules-workspace-content="true"');
  });

  it('exposes Settings only for operational roles with settings authority', () => {
    for (const marker of [
      "'/admin/settings'",
      "{ id: 'customer-settings', label: 'Settings', href: '/customer/settings'",
      "'/broker/settings'",
      "'/driver/settings'",


    ]) expect(shell).toContain(marker);
    expect(roles).toContain("{ id: 'dispatcher-settings', label: 'Settings'");
    expect(roles).toContain("{ id: 'finance-settings', label: 'Settings'");
    expect(roles).toContain("{ id: 'compliance-settings', label: 'Settings'");
    expect(shell).toContain('getVisibleWorkspaceNav(role)');
    expect(shell).toContain('filterWorkspaceNavByAccess(base, role, user)');
    for (const role of ['finance','compliance'] as const) {
      const settings=getVisibleWorkspaceNav(role).flatMap(group=>group.items).filter(item=>item.href==='/admin/settings');
      expect(settings).toEqual([expect.objectContaining({ label:'Settings', capability:'settings.manage' })]);
    }
    expect(getVisibleWorkspaceNav('viewer').flatMap(group=>group.items).some(item=>item.href==='/admin/settings')).toBe(false);
  });

  it('does not duplicate Customer primary navigation as dashboard quick links', () => {
    expect(customer).not.toContain('customer-dashboard-footer-links');
    expect(customer).not.toContain("router.push('/customer/post-load')");
  });

  it('routes editable pending onboarding sessions back to recovery', () => {
    expect(auth).toContain("['invited', 'draft', 'in_progress', 'request_changes']");
    expect(auth).toContain("return { success: true, route: '/onboarding/resume' }");
    expect(login).toContain("result.route === '/driver/change-password'");
    expect(login).toContain('selfServiceDocuments && safeNextPath ? safeNextPath : result.route');
    expect(login).toContain('router.replace(destination)');
  });

  it('does not fold Super Admin into the operational shell contract', () => {
    expect(shell).not.toContain('Platform owner primary navigation');
  });
});

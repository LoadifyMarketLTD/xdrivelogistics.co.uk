import fs from 'node:fs';
import path from 'node:path';

describe('Carrier settings and navbar consolidation contract', () => {
  const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
  const workspace = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/workspace-shell.tsx'), 'utf8');
  const sidebar = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/components/console/app-sidebar.tsx'), 'utf8');
  const settings = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/RoleSettingsWorkspace.tsx'), 'utf8');

  it('keeps Carrier navigation curated instead of re-injecting every leftover route', () => {
    const carrier = shell.slice(shell.indexOf('export function composeCarrierPrimaryNav'), shell.indexOf('export function composeFleetPrimaryNav'));
    expect(carrier).toContain("['carrier-settings', 'Settings', '/admin/settings']");
    expect(carrier).toContain('const more: WorkspaceNavItem[] = [');
    expect(carrier).not.toContain('const represented = new Set(');
    expect(carrier).not.toContain('if (!represented.has(href))');
    expect(shell).not.toContain('settingsOwnedHrefs');
  });

  it('uses one original authenticated workspace sidebar and role identity', () => {
    expect(workspace).toContain('<AppSidebar groups={nav}');
    expect(workspace).toContain('<MobileNav items={mobile}');
    expect(sidebar).toContain('data-hercules-workspace-identity');
    expect(sidebar).toContain('{roleLabel}');
    expect(sidebar).toContain('{companyName}');
  });
  it('keeps Settings on original page primitives without context overrides', () => {
    expect(shell).not.toContain('CARRIER_PAGE_CONTEXTS');
    expect(workspace).not.toContain('data-page-context=');
    expect(settings).toContain('<PageContainer>');
    expect(settings).toContain('<PageHeader');
    expect(fs.existsSync(path.join(process.cwd(),'app/components/workspace/top-workspace-shell.css'))).toBe(false);
  });

});

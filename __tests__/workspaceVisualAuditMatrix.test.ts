import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const read=(p:string)=>readFileSync(resolve(process.cwd(),p),'utf8');
const sidebar=read('app/components/workspace/hercules/original/components/ui/sidebar.tsx');
const mobile=read('app/components/workspace/hercules/original/hooks/use-mobile.ts');
const shell=read('app/components/workspace/hercules/workspace-shell.tsx');
const superAdminShell = readFileSync(
  resolve(process.cwd(), 'app/super-admin/_components/SuperAdminWorkspaceShell.tsx'),
  'utf8',
);

const roleRoutes = [
  { role: 'admin', route: '/admin', actionCentre: '/admin/action-centre', notifications: '/admin/notifications' },
  { role: 'broker', route: '/broker', actionCentre: '/broker/action-centre', notifications: '/broker/notifications' },
  { role: 'customer', route: '/customer', actionCentre: '/customer/action-centre', notifications: '/customer/notifications' },
  { role: 'driver', route: '/driver', actionCentre: '/driver/action-centre', notifications: '/driver/notifications' },
  { role: 'super-admin', route: '/super-admin', actionCentre: '/super-admin', notifications: '/super-admin/notifications' },
] as const;

const viewports = [
  {label:'desktop',width:1440,expectedMobile:false},
  {label:'tablet',width:768,expectedMobile:false},
  {label:'mobile',width:390,expectedMobile:true},
] as const;

describe('workspace visual verification matrix evidence', () => {
  it('keeps the actual Original shell dimensions and mobile breakpoint, not retired measured geometry', () => {
    expect(sidebar).toContain('const SIDEBAR_WIDTH = "16rem"');
    expect(sidebar).toContain('const SIDEBAR_WIDTH_MOBILE = "18rem"');
    expect(sidebar).toContain('const SIDEBAR_WIDTH_ICON = "3rem"');
    expect(mobile).toContain('const MOBILE_BREAKPOINT = 768');
    expect(sidebar).toContain('readSidebarOpenPreference(document.cookie)');
    expect(sidebar).toContain('<Sheet open={openMobile} onOpenChange={setOpenMobile}>');
    expect(shell).toContain('data-hercules-original-sidebar-shell');
    expect(shell).toContain('<MobileNav');
  });

  it('keeps Super Admin on its separately authenticated Original governance boundary', () => {
    expect(superAdminShell).toContain('<SuperAdminHerculesShell');
    expect(superAdminShell).not.toContain('<WorkspaceShell');
    const bridge=readFileSync(resolve(process.cwd(),'app/super-admin/_components/SuperAdminHerculesShell.tsx'),'utf8');
    expect(bridge).toContain("user?.workspaceRole === 'platform_owner'");
    expect(bridge).toContain('authorized ? definition.nav : []');
    expect(bridge).toContain('<HerculesWorkspaceShell');
    expect(superAdminShell).toContain('definition={SUPER_ADMIN_WORKSPACE_DEFINITION}');
    expect(superAdminShell).toContain("label: 'Command Centre'");
    expect(superAdminShell).not.toContain('Owner Console');
    expect(superAdminShell).toContain('/super-admin/compliance/documents');
    expect(superAdminShell).toContain('/super-admin/compliance/fraud-cases');
  });

  it.each(roleRoutes)('ensures role route pages exist for $role', ({ route, actionCentre, notifications }) => {
    expect(existsSync(resolve(process.cwd(), 'app', route.replace(/^\//, ''), 'page.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app', actionCentre.replace(/^\//, ''), 'page.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app', notifications.replace(/^\//, ''), 'page.tsx'))).toBe(true);
  });

  it.each(viewports)('documents actual Original mobile behavior at $label width', ({width,expectedMobile})=>{
    const match=mobile.match(/const MOBILE_BREAKPOINT = (\d+)/);
    expect(match).toBeTruthy();
    expect(width<Number(match![1])).toBe(expectedMobile);
    expect(mobile).toContain('window.innerWidth < MOBILE_BREAKPOINT');
  });
});

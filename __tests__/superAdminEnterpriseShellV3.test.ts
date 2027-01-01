import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const historicalContract = source('docs/super-admin/FUNCTIONAL_SECURITY_CONTRACT.md');
const workspace = source('app/super-admin/_components/SuperAdminWorkspaceShell.tsx');
const layout = source('app/super-admin/layout.tsx');
const bridge = source('app/super-admin/_components/SuperAdminHerculesShell.tsx');
const shell = source('app/components/workspace/hercules/workspace-shell.tsx');
const sidebar = source('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
const sidebarProvider = source('app/components/workspace/hercules/original/components/ui/sidebar.tsx');
const topbar = source('app/components/workspace/hercules/original/components/console/top-bar.tsx');
const mobile = source('app/components/workspace/hercules/original/components/console/mobile-nav.tsx');

describe('Super Admin protected Original 4179 shell', () => {
  it('preserves historical blueprint evidence while the active workspace invokes Original 4179', () => {
    expect(historicalContract).toContain('Functional, Data & Security Contract');
    expect(historicalContract).toContain('MASTER CONTRACT FINAL v2 is cancelled');
    expect(historicalContract).toContain('VISUAL MANDATE RETIRED 2027-01-01');
    expect(historicalContract).toContain('VISUAL AUTHORITY — HERCULES ORIGINAL 4179 ONLY');
    expect(historicalContract).not.toContain('Canonical radius: 8px');
    expect(workspace).toContain('<SuperAdminHerculesShell');
    expect(bridge).toContain('<HerculesWorkspaceShell');
    expect(shell).toContain('original/components/console/app-sidebar');
  });

  it('removes cancelled visual layers while retaining the protected dynamic layout', () => {
    for(const file of ['super-admin-v2-icon-enforcement.css','super-admin-master-contract.css','super-admin-visual-contract.css','super-admin-cx-typography.css']) expect(layout).not.toContain(file);
    expect(layout).toContain("export const dynamic = 'force-dynamic'");
    expect(layout).toContain('index: false, follow: false');
    expect(layout).toContain('<SuperAdminWorkspaceShell>');
  });

  it('uses the actual Original Sidebar and TopBar for the signed-in platform identity', () => {
    for(const part of ['<SidebarProvider','<AppSidebar','<SidebarInset','<TopBar','<MobileNav']) expect(shell).toContain(part);
    expect(bridge).toContain("user?.workspaceRole === 'platform_owner'");
    expect(bridge).toContain('const groups = authorized ? definition.nav : []');
    expect(bridge).toContain('ready={authorized && !isLoading}');
    expect(bridge).toContain('XDrive Logistics');
    expect(bridge).not.toContain('<SuperAdminNavbar');
    expect(bridge).not.toContain('CargoMax');
    expect(bridge).not.toContain('ShipNow');
  });

  it('uses the Original icon navigation instead of cancelled glyphs', () => {
    expect(sidebar).toContain('lucide-react');
    expect(sidebar).toContain('data-hercules-original-sidebar="true"');
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    for(const glyph of ['◈','✦','☐']) expect(sidebar).not.toContain(glyph);
  });

  it('preserves every critical Super Admin destination in the existing authorised definition', () => {
    for (const href of [
      '/super-admin','/super-admin/operations/control-centre','/super-admin/search','/super-admin/analytics',
      '/super-admin/health','/super-admin/notifications','/super-admin/marketplace','/super-admin/operations/jobs',
      '/super-admin/operations/quotes','/super-admin/operations/allocations','/super-admin/operations/pods',
      '/super-admin/operations/fleet-positions','/super-admin/fleet/vehicles','/super-admin/fleet/return-journeys',
      '/super-admin/companies','/super-admin/finance','/super-admin/compliance/documents','/super-admin/support/tickets',
      '/super-admin/settings/audit-logs',
    ]) expect(workspace).toContain("href: '"+href+"'");
  });

  it('retains persistent desktop collapse and actual Original mobile drawer fallback', () => {
    expect(sidebarProvider).toContain('SIDEBAR_COOKIE_NAME');
    expect(sidebarProvider).toContain('document.cookie =');
    // Writing a cookie alone is not persistence: the next mount must consume its value.
    expect(sidebarProvider).toMatch(/document\.cookie\s*(?:\.split|\]|;|\)|,)|=\s*document\.cookie\b/);
    expect(sidebarProvider).toContain('setOpenMobile');
    expect(sidebarProvider).toContain('<Sheet open={openMobile} onOpenChange={setOpenMobile}>');
    expect(sidebarProvider).toContain('data-mobile="true"');
    expect(shell).toContain('<MobileNav');
  });

  it('keeps the original fixed full-viewport sidebar and independent scrollable content', () => {
    expect(sidebarProvider).toContain('fixed inset-y-0');
    expect(sidebarProvider).toContain('h-svh');
    expect(sidebarProvider).toContain('overflow-auto');
    expect(shell).toContain('<SidebarInset');
    expect(shell).toContain('data-hercules-workspace-content');
  });

  it('uses the Original collapsible sidebar hierarchy and active page semantics, not duplicate old navigation', () => {
    expect(sidebar).toContain('collapsible="icon"');
    expect(sidebarProvider).toContain('data-active:bg-sidebar-accent');
    expect(sidebar).toContain('data-hercules-workspace-identity');
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    expect(shell).not.toContain('<SuperAdminCardNavigationShell');
    expect(shell).not.toContain('top-workspace-nav--primary');
  });

  it('retains governed search, notifications, action centre and owner controls', () => {
    expect(bridge).toContain("router.push('/super-admin/search?q=' + encodeURIComponent(query.trim()))");
    expect(bridge).toContain('if (!authorized || !query.trim()) return');
    expect(workspace).toContain("href: '/super-admin/action-centre'");
    expect(workspace).toContain("href: '/super-admin/notifications'");
    expect(workspace).toContain("href: '/super-admin/platform'");
    expect(bridge).toContain('user.email');
    expect(bridge).toContain("accountHref={authorized ? '/super-admin/account' : undefined}");
    expect(bridge).toContain("window.location.assign('/auth/sign-out')");
    expect(topbar).toContain('aria-label="Account menu"');
    expect(topbar).toContain('onClick={p.onSignOut}');
    expect(topbar).toContain('My account');
    expect(topbar).not.toContain('SuperAdminNavbar');
  });

  it('does not repeat sidebar page identity in a second shell context banner', () => {
    for(const marker of ['GROUP_DESCRIPTIONS','showContextBar','styles.contextBar','currentTarget?.label']) expect(bridge+shell).not.toContain(marker);
  });

  it('keeps tenant workspaces outside the Platform Owner navigation', () => {
    for(const href of ['/broker','/driver','/customer','/admin']) expect(workspace).not.toContain("href: '"+href+"'");
    expect(bridge).toContain('const groups = authorized ? definition.nav : []');
  });

  it('provides accessible Original navigation controls and active-page semantics', () => {
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    expect(bridge).toContain('aria-label="Search platform"');
    expect(topbar).toContain('<SidebarTrigger');
    expect(sidebarProvider).toContain('Toggle Sidebar');
    expect(sidebarProvider).toContain('<SheetHeader');
    expect(mobile).toContain('aria-label');
    expect(topbar).toContain('aria-label="Account menu"');
  });
});

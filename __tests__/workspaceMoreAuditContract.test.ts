import type { WorkspaceNavGroup } from '../lib/workspaceRole';
import fs from 'node:fs';
import path from 'node:path';

import { isCapabilityAllowedForPath } from '../lib/roleCapabilities';
import { getVisibleWorkspaceNav, getWorkspaceDefinition, type WorkspaceRole } from '../lib/workspaceRole';
import { herculesRoleNav ,herculesRoleContextLinks} from '../app/components/workspace/hercules/app-sidebar-navigation';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const activeContext = (workspaceRole: WorkspaceRole) => ({
  workspaceRole,
  membershipRole: workspaceRole === 'dispatcher'
    ? 'dispatcher'
    : ['company_owner', 'company_admin', 'carrier_admin'].includes(workspaceRole)
      ? 'owner'
      : null,
  accountStatus: 'active',
  companyStatus: 'active',
  driverId: workspaceRole === 'driver' || workspaceRole === 'owner_driver' ? 'driver-fixture' : null,
  driverStatus: workspaceRole === 'driver' || workspaceRole === 'owner_driver' ? 'active' : null,
  appAccess: workspaceRole === 'driver' || workspaceRole === 'owner_driver' ? true : null,
  canCommercialBid: workspaceRole === 'owner_driver' ? true : false,
});

const allReachable=(nav:readonly WorkspaceNavGroup[],home:string,role?:string)=>{const primary=herculesRoleNav(nav,home,role).flatMap(g=>g.items);return [...new Set([...primary.map(i=>i.href),...primary.flatMap(i=>{const [p,q='']=i.href.split('?');return herculesRoleContextLinks(nav,p,q,home,role).map(x=>x.href)})])]};
describe('workspace More audit contract', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const original=read('app/components/workspace/hercules/workspace-shell.tsx');
  it('uses the actual Original sidebar and managed portal rather than a measured More overlay',()=>{
    expect(original).toContain('<AppSidebar');
    expect(original).toContain('<TopBar');
    expect(original).toContain('<MobileNav');
    const sidebar=read('app/components/workspace/hercules/original/components/ui/sidebar.tsx');
    const dropdown=read('app/components/workspace/hercules/original/components/ui/dropdown-menu.tsx');
    expect(sidebar).toContain('<Sheet open={openMobile} onOpenChange={setOpenMobile}>');
    expect(dropdown).toContain('MenuPrimitive.Portal');
    expect(dropdown).toContain('MenuPrimitive.Popup');
    expect(fs.existsSync(path.join(process.cwd(),'app/components/workspace/top-workspace-shell.css'))).toBe(false);
  });
  it('keeps complete role-authorized groups instead of projecting them through the obsolete Primary/More layout',()=>{
    expect(shell).toContain('const accessibleBase = filterWorkspaceNavByAccess(base, role, user)');
    expect(shell).toContain('mergeCanonicalNavFallback(preferred, accessibleBase)');
    expect(shell).toContain('return accessibleBase;');
    expect(original).toContain('const authorized = p.ready ? p.groups : []');
    for(const role of ['fleet_manager','dispatcher','broker','customer','driver','owner_driver'] as WorkspaceRole[]){
      const input=getVisibleWorkspaceNav(role);
      const rendered=herculesRoleNav(input,getWorkspaceDefinition(role).homeHref,role).flatMap(g=>g.items);
      const inputHrefs=input.flatMap(g=>g.items.map(i=>i.href));
      for(const href of inputHrefs)expect(allReachable(input,getWorkspaceDefinition(role).homeHref,role).includes(href),role+': '+href).toBe(true);
      expect(new Set(rendered.map(i=>i.href)).size).toBe(rendered.length);
    }
  });
  it('retains canonical role destinations and keeps compatibility redirects out of the direct role nav',()=>{
    const broker=getVisibleWorkspaceNav('broker').flatMap(g=>g.items.map(i=>i.href));
    const customer=getVisibleWorkspaceNav('customer').flatMap(g=>g.items.map(i=>i.href));
    expect(broker).toContain('/broker/carrier-network/directory');
    expect(customer).toContain('/customer/network/directory');
    for(const href of ['/broker/compare-quotes','/broker/awards'])expect(broker).not.toContain(href);
    expect(customer).not.toContain('/customer/awards');
    expect(read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx')).toContain('aria-current={active ? "page" : undefined}');
  });

  it('keeps every retained More destination permitted for its operational role', () => {
    const routes: Array<[WorkspaceRole, string[]]> = [
      ['company_admin', ['/admin/action-centre', '/admin/bulk-import', '/admin/jobs', '/admin/fleet/assignments', '/admin/pod', '/admin/invoices', '/admin/documents', '/admin/messages', '/admin/event-log']],
      ['broker', ['/broker/bulk-import', '/broker/customers', '/broker/margins', '/broker/messages', '/broker/event-log', '/broker/disputes', '/broker/customer-invoices', '/broker/carrier-costs', '/broker/reports', '/broker/team']],
      ['customer', ['/customer/bulk-import', '/customer/deliveries', '/customer/documents', '/customer/updates', '/customer/messages', '/customer/disputes', '/customer/event-log', '/customer/invoices', '/customer/team']],
      ['driver', ['/driver/messages', '/driver/event-log']],
      ['owner_driver', ['/driver/availability', '/driver/load-alerts', '/driver/nearby', '/driver/documents', '/driver/finance', '/driver/messages', '/driver/event-log']],
      ['fleet_manager', ['/admin/action-centre', '/admin/fleet/assignments', '/admin/fleet/maintenance', '/admin/incidents', '/admin/messages', '/admin/event-log', '/admin/invoices', '/admin/fleet/compliance']],
      ['dispatcher', ['/admin/action-centre', '/admin/bulk-import', '/admin/incidents', '/admin/pod', '/admin/messages', '/admin/event-log']],
    ];

    for (const [role, paths] of routes) {
      for (const pathname of paths) {
        expect(isCapabilityAllowedForPath(pathname, null, activeContext(role)), `${role}: ${pathname}`).toBe(true);
      }
    }
  });

  it('does not duplicate the primary Post Load action inside the role-authorized auxiliary groups',()=>{
    expect(shell).toContain('item.href !== definition.primaryAction?.href');
    expect(shell).toContain('const showPostLoadAction');
    expect(shell).toContain("label: 'POST LOAD', href: postLoadTargetHref");
    expect(original).toContain('actions={p.ready ? p.actions : []}');
  });

  it('retires the obsolete standalone Driver More cards in favour of the canonical shell', () => {
    const driverMore = read('app/driver/more/page.tsx');
    expect(driverMore).toContain("redirect('/driver')");
    expect(driverMore).not.toContain('Compliance');
    expect(driverMore).not.toContain('Support');
  });
});

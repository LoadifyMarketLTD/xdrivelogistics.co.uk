import type { WorkspaceNavGroup } from '../lib/workspaceRole';
import {describe,it,expect} from 'vitest';
import {getVisibleWorkspaceNav} from '../lib/workspaceRole';
import {herculesRoleNav,herculesRoleActiveHref,herculesRoleContextLinks} from '../app/components/workspace/hercules/app-sidebar-navigation';
const allReachable=(nav:readonly WorkspaceNavGroup[],home:string,role?:string)=>{const primary=herculesRoleNav(nav,home,role).flatMap(g=>g.items);return [...new Set([...primary.map(i=>i.href),...primary.flatMap(i=>{const [p,q='']=i.href.split('?');return herculesRoleContextLinks(nav,p,q,home,role).map(x=>x.href)})])]};
describe('Hercules internal role presentation boundary',()=>{
 it('renders no internal destinations without XDrive authorization',()=>{expect(herculesRoleNav([],'/admin')).toEqual([])});
 it.each(['fleet_manager','dispatcher','finance','compliance','viewer'] as const)('preserves every existing authorized %s destination without inventing routes',role=>{const nav=getVisibleWorkspaceNav(role);const home=nav[0].items[0].href;const result=herculesRoleNav(nav,home,role);expect(result[0].label).toBe('Workspace');expect(result[0].items[0].href).toBe(home);expect(allReachable(nav,home,role).sort()).toEqual([...new Set(nav.flatMap(g=>g.items.map(i=>i.href)))].sort());expect(herculesRoleActiveHref(nav,home,'',home)).toBe(home)});
 it('selects exact document query views and nested job routes',()=>{const nav=getVisibleWorkspaceNav('compliance');expect(herculesRoleActiveHref(nav,'/admin/documents','type=vehicle','/admin/documents')).toBe('/admin/documents');const viewer=getVisibleWorkspaceNav('viewer');expect(herculesRoleActiveHref(viewer,'/admin/jobs/example','','/admin')).toBe('/admin/jobs')});
});

import type { WorkspaceNavGroup } from '../lib/workspaceRole';
import {describe,it,expect} from 'vitest';
import {getVisibleWorkspaceNav,getWorkspaceDefinition} from '../lib/workspaceRole';
import {herculesRoleNav,herculesRoleActiveHref,herculesMobileNav,herculesRoleContextLinks} from '../app/components/workspace/hercules/app-sidebar-navigation';
const allReachable=(nav:readonly WorkspaceNavGroup[],home:string,role?:string)=>{const primary=herculesRoleNav(nav,home,role).flatMap(g=>g.items);return [...new Set([...primary.map(i=>i.href),...primary.flatMap(i=>{const [p,q='']=i.href.split('?');return herculesRoleContextLinks(nav,p,q,home,role).map(x=>x.href)})])]};
describe('Hercules commercial portals',()=>{
 it.each(['broker','customer'] as const)('preserves all %s destinations without cross-portal links',role=>{
 const nav=getVisibleWorkspaceNav(role);const home=getWorkspaceDefinition(role).homeHref;
 const sections=herculesRoleNav(nav,home);
 expect(sections[0].items[0].href).toBe(home);
 const original=nav.flatMap(g=>g.items);
 const displayed=sections.flatMap(g=>g.items);
 const allowedAliases=(role==='broker'?[['/broker/jobs','tracking'],['/broker/jobs','map']]:[['/customer/tracking','map']]).filter(([base])=>original.some(i=>i.href===base&&i.capability==='jobs.track')).map(([base,view])=>base+'?view='+view);
 expect(allReachable(nav,home,role).sort()).toEqual([...new Set([...original.map(i=>i.href),...allowedAliases])].sort());
 for(const href of allowedAliases){const alias=displayed.find(i=>i.href===href);const base=original.find(i=>i.href===href.split('?')[0]);expect(alias?.capability).toBe(base?.capability)}
 const withoutTrack=nav.map(g=>({...g,items:g.items.filter(i=>i.capability!=='jobs.track')}));
 expect(herculesRoleNav(withoutTrack,home).flatMap(g=>g.items).some(i=>allowedAliases.includes(i.href))).toBe(false);
 expect(sections.flatMap(g=>g.items).every(i=>i.href.startsWith('/'+role))).toBe(true);
 expect(sections.find(g=>g.label==='Freight exchange')).toBeDefined();
 expect(herculesRoleActiveHref(nav,home+'/unknown','',home)).toBeUndefined();
 });
 it('does not add commercial mobile destinations to an execution-only account',()=>{const nav=herculesRoleNav(getVisibleWorkspaceNav('driver'),'/driver');expect(herculesMobileNav(nav,'driver').every(item=>item.href.startsWith('/driver/'))).toBe(true)});
 it('selects nested register and query variants without changing destination',()=>{const nav=[{id:'customer',label:'Customer',items:[{id:'home',label:'Dashboard',href:'/customer'},{id:'quotes',label:'Quotes',href:'/customer/quotes'},{id:'pending',label:'Pending',href:'/customer/quotes?status=pending_acceptance'}]}];expect(herculesRoleActiveHref(nav,'/customer/quotes','status=pending_acceptance','/customer')).toBe('/customer/quotes');});
});
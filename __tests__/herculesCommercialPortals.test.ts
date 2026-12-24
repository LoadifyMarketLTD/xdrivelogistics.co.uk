import {describe,it,expect} from 'vitest';
import {getVisibleWorkspaceNav,getWorkspaceDefinition} from '../lib/workspaceRole';
import {herculesRoleNav,herculesRoleActiveHref,herculesMobileNav} from '../app/components/workspace/hercules/app-sidebar-navigation';
describe('Hercules commercial portals',()=>{
 it.each(['broker','customer'] as const)('preserves all %s destinations without cross-portal links',role=>{
 const nav=getVisibleWorkspaceNav(role);const home=getWorkspaceDefinition(role).homeHref;
 const sections=herculesRoleNav(nav,home);
 expect(sections[0].items[0].href).toBe(home);
 expect(sections.flatMap(g=>g.items.map(i=>i.href)).sort()).toEqual([...new Set(nav.flatMap(g=>g.items.map(i=>i.href)))].sort());
 expect(sections.flatMap(g=>g.items).every(i=>i.href.startsWith('/'+role))).toBe(true);
 expect(sections.find(g=>g.label==='Freight exchange')).toBeDefined();
 expect(herculesRoleActiveHref(nav,home+'/unknown','',home)).toBeUndefined();
 });
 it('does not add commercial mobile destinations to an execution-only account',()=>{const nav=herculesRoleNav(getVisibleWorkspaceNav('driver'),'/driver');expect(herculesMobileNav(nav,'driver').every(item=>item.href.startsWith('/driver/'))).toBe(true)});
 it('selects nested register and query variants without changing destination',()=>{const nav=[{id:'customer',label:'Customer',items:[{id:'home',label:'Dashboard',href:'/customer'},{id:'quotes',label:'Quotes',href:'/customer/quotes'},{id:'pending',label:'Pending',href:'/customer/quotes?status=pending_acceptance'}]}];expect(herculesRoleActiveHref(nav,'/customer/quotes','status=pending_acceptance','/customer')).toBe('/customer/quotes?status=pending_acceptance');});
});
import { describe, expect, it } from 'vitest';
import { herculesCompanyNav, herculesActiveHref, herculesContextLinks } from '../app/components/workspace/hercules/app-sidebar-navigation';
import { composeCompanyAdminSidebarNav } from '../app/components/workspace/companyAdminSidebarNav';
import type { WorkspaceNavGroup } from '../lib/workspaceRole';
const authorized=(paths:string[]):WorkspaceNavGroup[]=>[{id:'allowed',label:'Allowed',items:paths.map((href,i)=>({id:String(i),href,label:href}))}];
const routes=['/admin','/admin/operations-centre','/admin/fleet/positions','/admin/action-centre','/admin/messages','/admin/marketplace','/admin/exchange','/admin/jobs','/admin/diary','/admin/freight-vision','/admin/pod','/admin/fleet/vehicles','/admin/live-availability','/admin/invoices','/admin/documents','/admin/finance/reports','/admin/settings'];
describe('complete original Hercules Company Admin navigation adapter',()=>{
 it('uses precisely the original five operational groups and eighteen primary links in order',()=>{
  const g=herculesCompanyNav(authorized([...routes,'/admin/post-load','/admin/quotes','/admin/event-log','/admin/won-work']));
  expect(g.map(x=>x.label)).toEqual(['Workspace','Freight exchange','Operations','Resources','Business']);
  expect(g.map(x=>x.items.map(i=>i.label))).toEqual([['Dashboard','Command centre','Live map','Alerts','Messenger'],['Find loads','My loads','Quotes'],['Jobs and bookings','Transport diary','Tracking','Proof of delivery'],['Fleet and drivers','Availability'],['Finance','Compliance','Analytics','Settings']]);
  expect(g.flatMap(x=>x.items)).toHaveLength(18);
  expect(g[0].items.map(i=>i.href)).toEqual(['/admin','/admin/operations-centre','/admin/fleet/positions','/admin/action-centre','/admin/messages']);
 });
 it('never invents demo destinations or unauthorized primary links',()=>{
  expect(herculesCompanyNav([])).toEqual([]);
  expect(herculesCompanyNav(authorized(['/admin'])).flatMap(g=>g.items.map(i=>i.href))).toEqual(['/admin']);
  expect(herculesCompanyNav(authorized(['/admin/action-centre']))[0].items[0].label).toBe('Alerts');
 });
 it('keeps extra authorized functions in contextual page menus, never in the sidebar',()=>{
  const g=authorized([...routes,'/admin/quotes','/admin/bids','/admin/won-work','/admin/bulk-import','/admin/network-tools','/admin/support']);
  expect(herculesCompanyNav(g).flatMap(x=>x.items.map(i=>i.href))).not.toContain('/admin/quotes');
  expect(herculesContextLinks(g,'/admin/exchange','').map(i=>i.href)).toEqual(['/admin/quotes','/admin/bids','/admin/won-work']);
  expect(herculesActiveHref(g,'/admin/quotes','')).toBe('/admin/exchange');
  expect(herculesContextLinks(g,'/admin/jobs','').map(i=>i.href)).toContain('/admin/bulk-import');
  expect(herculesContextLinks(g,'/admin/settings','').map(i=>i.href)).toEqual(['/admin/network-tools','/admin/support']);
 });
 it('selects My loads only with existing jobs access and its matching view',()=>{
  const g=authorized(routes);
  expect(herculesActiveHref(g,'/admin/jobs','view=my-loads')).toBe('/admin/jobs?view=my-loads');
  expect(herculesActiveHref(g,'/admin/jobs','')).toBe('/admin/jobs');
  expect(herculesActiveHref(g,'/admin/jobs/abc','')).toBe('/admin/jobs');
  expect(herculesActiveHref(g,'/admin/unknown','')).toBeUndefined();
 });
 it('retains authorized fleet subpage active states and map/compliance semantics',()=>{
  const g=composeCompanyAdminSidebarNav(authorized([...routes,'/admin/drivers','/admin/fleet/returns']));
  expect(herculesActiveHref(g,'/admin/drivers','manage=1')).toBe('/admin/fleet/vehicles');
  expect(herculesActiveHref(g,'/admin/fleet/positions','')).toBe('/admin/fleet/positions');
  expect(herculesActiveHref(g,'/admin/freight-vision','')).toBe('/admin/freight-vision');
  expect(herculesActiveHref(g,'/admin/documents/expiry','')).toBe('/admin/documents');
 });
});

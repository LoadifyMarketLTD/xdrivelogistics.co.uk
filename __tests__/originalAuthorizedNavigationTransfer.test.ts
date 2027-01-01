import { describe, expect, it } from 'vitest';
import { composeBrokerPrototypeNav, composeCustomerPrototypeNav, mergeCanonicalNavFallback } from '../app/components/workspace/useWorkspaceBinding';
import { herculesMobileNav, herculesRoleNav ,herculesRoleContextLinks} from '../app/components/workspace/hercules/app-sidebar-navigation';
import { getVisibleWorkspaceNav, type WorkspaceNavGroup } from '../lib/workspaceRole';
const hrefs=(g:readonly {items:readonly {href:string}[]}[])=>g.flatMap(group=>group.items.map(item=>item.href));
const allReachable=(nav:readonly WorkspaceNavGroup[],home:string,role?:string)=>{const primary=herculesRoleNav(nav,home,role).flatMap(g=>g.items);return [...new Set([...primary.map(i=>i.href),...primary.flatMap(i=>{const [p,q='']=i.href.split('?');return herculesRoleContextLinks(nav,p,q,home,role).map(x=>x.href)})])]};
describe('permission-filtered original navigation transfer',()=>{
  it.each([['broker','/broker','/broker/jobs',composeBrokerPrototypeNav] as const,['customer','/customer','/customer/tracking',composeCustomerPrototypeNav] as const])('retains canonical tracking authority metadata and all supplied eligible routes for %s',(role,home,tracking,prototype)=>{
    const canonical=getVisibleWorkspaceNav(role);
    const preferred=prototype();
    const merged=mergeCanonicalNavFallback(preferred,canonical);
    expect(merged.flatMap(g=>g.items).find(i=>i.href===tracking)?.capability).toBe('jobs.track');
    expect(new Set(hrefs(merged))).toEqual(new Set([...hrefs(canonical),...hrefs(preferred)]));
    expect(hrefs(merged)).toHaveLength(new Set(hrefs(merged)).size);
    const displayed=herculesRoleNav(merged,home);
    expect(allReachable(merged,home,role)).toEqual(expect.arrayContaining(hrefs(merged)));
    expect(hrefs(displayed)).toContain(tracking+'?view=map');
    if(role==='broker')expect(hrefs(displayed)).toContain(tracking+'?view=tracking');
    expect(hrefToCapability(displayed,tracking+'?view=map')).toBe('jobs.track');
  });
  it('preserves owner exact queries and all authorized base links',()=>{
    const owner=getVisibleWorkspaceNav('owner_driver');
    const extra:WorkspaceNavGroup={id:'posted',label:'Owner loads',items:[{id:'posted',label:'Posted loads',href:'/driver/posted-loads',capability:'jobs.view'}]};
    const output=herculesRoleNav([...owner,extra],'/driver');
    expect(allReachable([...owner,extra],'/driver','owner_driver')).toEqual(expect.arrayContaining(hrefs([...owner,extra])));
    expect(output.flatMap(g=>g.items).find(i=>i.href==='/driver/posted-loads')?.label).toBe('My loads');
    expect(hrefs(output)).not.toContain('/admin/operations-centre');
    expect(herculesMobileNav(output,'owner_driver').map(i=>i.label)).toEqual(['Loads','Quotes','My Jobs','Diary']);
  });
  it('honors the original two-module carrier mobile contract, never adds absent authority',()=>{
    const groups:WorkspaceNavGroup[]=[{id:'authorized',label:'Allowed',items:[{id:'home',label:'Dashboard',href:'/admin'},{id:'jobs',label:'Jobs',href:'/admin/jobs'},{id:'diary',label:'Diary',href:'/admin/diary'},{id:'command',label:'Operations',href:'/admin/operations-centre',capability:'jobs.dispatch'}]}];
    const output=herculesRoleNav(groups,'/admin');
    expect(output.flatMap(g=>g.items).find(i=>i.href==='/admin/operations-centre')?.label).toBe('Command centre');
    for(const role of ['company_owner','company_admin','carrier_admin','fleet_manager','dispatcher'])expect(herculesMobileNav(output,role).map(i=>i.label)).toEqual(['Jobs','Diary']);
    expect(hrefs(herculesRoleNav([{...groups[0],items:[groups[0].items[0]]}],'/admin'))).toEqual(['/admin']);
  });
});
function hrefToCapability(groups: ReturnType<typeof herculesRoleNav>,href:string){return groups.flatMap(g=>g.items).find(i=>i.href===href)?.capability;}

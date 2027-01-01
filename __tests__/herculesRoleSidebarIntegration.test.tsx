import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { readFileSync } from 'node:fs';
import HerculesWorkspaceShell from '../app/components/workspace/hercules/workspace-shell';
import { herculesMobileNav, herculesRoleNav, herculesRoleActiveHref, herculesRoleContextLinks } from '../app/components/workspace/hercules/app-sidebar-navigation';
import type { WorkspaceNavGroup } from '../lib/workspaceRole';
vi.mock('next/navigation',()=>({useSearchParams:()=>new URLSearchParams('')}));
vi.mock('next/link',()=>({default:({href,children,prefetch:_prefetch,...props}:ComponentProps<'a'>&{prefetch?:boolean})=><a href={href} {...props}>{children}</a>}));
const groups=(paths:string[]):WorkspaceNavGroup[]=>[{id:'authorized',label:'Allowed',items:paths.map((href,index)=>({id:String(index),label:href,href}))}];
const allReachable=(nav:readonly WorkspaceNavGroup[],home:string,role?:string)=>{const primary=herculesRoleNav(nav,home,role).flatMap(g=>g.items);return [...new Set([...primary.map(i=>i.href),...primary.flatMap(i=>{const [p,q='']=i.href.split('?');return herculesRoleContextLinks(nav,p,q,home,role).map(x=>x.href)})])]};
describe('Original Hercules sidebar for actual non-admin role shells',()=>{
 it.each([['Fleet Manager','/admin'],['Dispatcher','/admin'],['Broker','/broker'],['Customer','/customer'],['Company Driver','/driver'],['Owner Driver','/driver']])('%s keeps exactly authorized links', (roleLabel,homeHref)=>{
   const authorized=groups([homeHref,homeHref+'/jobs',homeHref+'/messages',homeHref+'/settings']);
   const role=roleLabel.toLowerCase().replace(' ','_');
   const output=herculesRoleNav(authorized,homeHref,role);
   expect(allReachable(authorized,homeHref,role).sort()).toEqual(authorized[0].items.map(item=>item.href).sort());
   expect(herculesRoleActiveHref(authorized,homeHref+'/jobs/123','',homeHref,role)).toBe(homeHref+'/jobs');
   const html=renderToStaticMarkup(<HerculesWorkspaceShell role={roleLabel.toLowerCase().replace(' ','_')} groups={authorized} ready pathname={homeHref+'/jobs'} roleLabel={roleLabel} homeHref={homeHref} companyAdminNavigation={false} companyName="Verified company" account="user@example.test" alertsHref={homeHref+'/notifications'} unread={0} actions={[]} onNavigate={()=>{}} onPrefetch={()=>{}} onSignOut={()=>{}}><p>Page</p></HerculesWorkspaceShell>);
   expect(html).toContain('data-hercules-original-sidebar="true"');
   expect(html).toContain(roleLabel+' navigation');
   expect(html).toContain('data-slot="sidebar-trigger"');
   expect(html).toContain('aria-current="page"');
   expect(html).not.toContain('href="/admin/approvals"');
 });
 it('uses the original labels and order for modules XDrive already serves',()=>{
   const nav=herculesRoleNav(groups(['/driver/settings','/driver/jobs','/driver/history','/driver/quotes','/driver/loads','/driver/action-centre','/driver','/driver/won-work']),'/driver');
   expect(nav.map(group=>[group.label,group.items.map(item=>item.label)])).toEqual([
     ['Workspace',['Dashboard','Alerts']],['Freight exchange',['Find loads','Quotes']],
     ['Operations',['Jobs and bookings','Transport diary']],['Business',['Settings']]]);
   expect(herculesMobileNav(nav,'owner_driver').map(item=>[item.label,item.href])).toEqual([['Loads','/driver/loads'],['Quotes','/driver/quotes'],['My Jobs','/driver/jobs'],['Diary','/driver/history']]);
   expect(herculesMobileNav(herculesRoleNav(groups(['/driver','/driver/jobs','/driver/history']),'/driver','driver'),'driver').map(item=>item.label)).toEqual(['Jobs','Diary']);
 });
 it('projects original shipper tracking and map views only through existing authorized capability',()=>{
   const broker:WorkspaceNavGroup[]=[{id:'authorized',label:'Broker',items:[{id:'home',label:'Dashboard',href:'/broker'},{id:'jobs',label:'Jobs',href:'/broker/jobs',capability:'jobs.track'},{id:'availability',label:'Availability',href:'/broker/availability'},{id:'pod',label:'POD',href:'/broker/pod-review'}]}];
   const b=herculesRoleNav(broker,'/broker').flatMap(g=>g.items);
   for(const [label,href] of [['Jobs and bookings','/broker/jobs'],['Tracking','/broker/jobs?view=tracking'],['Live map','/broker/jobs?view=map']])expect(b.find(i=>i.href===href)).toMatchObject({label,capability:'jobs.track'});
   expect(b.some(i=>i.href==='/broker/availability')).toBe(false); expect(allReachable(broker,'/broker','broker')).toContain('/broker/availability');
   expect(b.find(i=>i.href==='/broker/pod-review')?.label).toBe('Proof of delivery');
   expect(herculesRoleActiveHref(broker,'/broker/jobs','view=map','/broker')).toBe('/broker/jobs?view=map');
   expect(herculesRoleActiveHref(broker,'/broker/jobs','view=tracking','/broker')).toBe('/broker/jobs?view=tracking');
   expect(herculesRoleActiveHref(broker,'/broker/jobs','job=abc','/broker')).toBe('/broker/jobs');
   const customer:WorkspaceNavGroup[]=[{id:'authorized',label:'Customer',items:[{id:'home',label:'Dashboard',href:'/customer'},{id:'tracking',label:'Tracking',href:'/customer/tracking',capability:'jobs.track'},{id:'documents',label:'Documents',href:'/customer/documents',capability:'jobs.view'}]}];
   const c=herculesRoleNav(customer,'/customer').flatMap(g=>g.items);
   expect(c.find(i=>i.href==='/customer/tracking?view=map')).toMatchObject({label:'Live map',capability:'jobs.track'});
   expect(c.find(i=>i.href==='/customer/tracking')?.label).toBe('Tracking');
   expect(c.find(i=>i.href==='/customer/documents')).toMatchObject({label:'Proof of delivery',capability:'jobs.view'});
   expect(herculesRoleActiveHref(customer,'/customer/tracking','view=map','/customer')).toBe('/customer/tracking?view=map');
   expect(herculesRoleNav(groups(['/broker','/broker/jobs']),'/broker').flatMap(g=>g.items.map(i=>i.href))).not.toContain('/broker/jobs?view=map');
   expect(herculesRoleNav(groups(['/customer']),'/customer').flatMap(g=>g.items.map(i=>i.href))).not.toContain('/customer/documents');
 });
 it('renders original governance groups and keeps authorized support contextual',()=>{
   const authorized:WorkspaceNavGroup[]=[{id:'governance',label:'Legacy platform governance',items:[{id:'home',label:'Command Centre',href:'/super-admin'},{id:'company',label:'Companies',href:'/super-admin/companies'},{id:'users',label:'Users',href:'/super-admin/users'}]},{id:'support',label:'Support',items:[{id:'tickets',label:'Tickets',href:'/super-admin/support/tickets'}]}];
   const nav=herculesRoleNav(authorized,'/super-admin','platform_owner');
   expect(nav.map(g=>[g.label,g.items.map(i=>i.label)])).toEqual([['Workspace',['Command centre']],['Platform governance',['Companies','Identity and access']]]);
   expect(allReachable(authorized,'/super-admin','platform_owner').sort()).toEqual(authorized.flatMap(g=>g.items.map(i=>i.href)).sort());
   expect(herculesRoleActiveHref(authorized,'/super-admin/companies/example','','/super-admin','platform_owner')).toBe('/super-admin/companies');
   expect(herculesRoleActiveHref(authorized,'/super-admin/unlisted','','/super-admin','platform_owner')).toBeUndefined();
   expect(herculesMobileNav(nav,'platform_owner').map(i=>i.href)).toEqual(['/super-admin/companies']);
   const html=renderToStaticMarkup(<HerculesWorkspaceShell role="platform_owner" groups={authorized} ready pathname="/super-admin/companies" roleLabel="Platform Owner" homeHref="/super-admin" companyAdminNavigation={false} companyName="Verified company" account="user@example.test" unread={null} actions={[]} onNavigate={()=>{}} onPrefetch={()=>{}} onSignOut={()=>{}}><p>Page</p></HerculesWorkspaceShell>);
   expect(html).toContain('Platform governance');expect(html).not.toContain('Legacy platform governance');expect(html).not.toContain('href="/super-admin/support/tickets"');expect(html).not.toContain('href="/forbidden"');
   expect(html).not.toContain('aria-label="Notifications');
 });
 it('mounts the original shell for the live roles without changing access filters',()=>{
   const shell=readFileSync('app/components/workspace/useWorkspaceBinding.ts','utf8');
   const presentation=readFileSync('app/components/workspace/hercules/connected-workspace.tsx','utf8');
   expect(presentation).toContain('<HerculesWorkspaceShell {...shell} hydrated={hydrated} carrierNavigation={carrierNavigation}>');
   expect(presentation).not.toMatch(/top-workspace-shell|driver-prototype-port/);
   expect(shell).toContain('groups: nav');
   expect(shell).toContain('companyAdminNavigation: companySidebarScope');
   expect(shell).toContain('filterWorkspaceNavByAccess(base, role, user)');
 });
});

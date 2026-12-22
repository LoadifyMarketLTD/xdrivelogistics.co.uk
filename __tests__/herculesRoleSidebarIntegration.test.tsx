import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { readFileSync } from 'node:fs';
import HerculesWorkspaceShell from '../app/components/workspace/hercules/workspace-shell';
import { herculesMobileNav, herculesRoleNav, herculesRoleActiveHref } from '../app/components/workspace/hercules/app-sidebar-navigation';
import type { WorkspaceNavGroup } from '../lib/workspaceRole';
vi.mock('next/navigation',()=>({useSearchParams:()=>new URLSearchParams('')}));
vi.mock('next/link',()=>({default:({href,children,prefetch:_prefetch,...props}:ComponentProps<'a'>&{prefetch?:boolean})=><a href={href} {...props}>{children}</a>}));
const groups=(paths:string[]):WorkspaceNavGroup[]=>[{id:'authorized',label:'Allowed',items:paths.map((href,index)=>({id:String(index),label:href,href}))}];
describe('Original Hercules sidebar for actual non-admin role shells',()=>{
 it.each([['Fleet Manager','/admin'],['Dispatcher','/admin'],['Broker','/broker'],['Customer','/customer'],['Company Driver','/driver'],['Owner Driver','/driver']])('%s keeps exactly authorized links', (roleLabel,homeHref)=>{
   const authorized=groups([homeHref,homeHref+'/jobs',homeHref+'/messages',homeHref+'/settings']);
   const output=herculesRoleNav(authorized,homeHref);
   expect(output.flatMap(group=>group.items.map(item=>item.href)).sort()).toEqual(authorized[0].items.map(item=>item.href).sort());
   expect(herculesRoleActiveHref(authorized,homeHref+'/jobs/123','',homeHref)).toBe(homeHref+'/jobs');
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
     ['Workspace',['Dashboard','Alerts']],['Freight exchange',['Find loads','Quotes','/driver/won-work']],
     ['Operations',['Jobs and bookings','Transport diary']],['Business',['Settings']]]);
   expect(herculesMobileNav(nav,'owner_driver').map(item=>[item.label,item.href])).toEqual([['Loads','/driver/loads'],['Quotes','/driver/quotes'],['My Jobs','/driver/jobs'],['Diary','/driver/history']]);
   expect(herculesMobileNav(nav,'driver').map(item=>item.label)).toEqual(['Jobs','Diary']);
 });
 it('mounts the original shell for the live roles without changing access filters',()=>{
   const shell=readFileSync('app/components/workspace/useWorkspaceBinding.ts','utf8');
   const presentation=readFileSync('app/components/workspace/hercules/connected-workspace.tsx','utf8');
   expect(presentation).toContain('<HerculesWorkspaceShell {...shell}>');
   expect(shell).toContain('groups: nav');
   expect(shell).toContain('companyAdminNavigation: companySidebarScope');
   expect(shell).toContain('filterWorkspaceNavByAccess(base, role, user)');
 });
});

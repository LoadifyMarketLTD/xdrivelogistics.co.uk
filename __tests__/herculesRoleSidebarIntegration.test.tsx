import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { readFileSync } from 'node:fs';
import AppSidebar from '../app/components/workspace/hercules/app-sidebar';
import { herculesRoleNav, herculesRoleActiveHref } from '../app/components/workspace/hercules/app-sidebar-navigation';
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
   const html=renderToStaticMarkup(<AppSidebar groups={authorized} ready pathname={homeHref+'/jobs'} roleLabel={roleLabel} homeHref={homeHref} companyAdminNavigation={false} companyName="Verified company" collapsed mobileOpen={false} onCloseMobile={()=>{}} onPrefetch={()=>{}}/>);
   expect(html).toContain('data-hercules-original-sidebar="true"');
   expect(html).toContain(roleLabel+' workspace sidebar');
   expect(html).toContain('data-collapsible="icon"');
   expect(html).toContain('aria-current="page"');
   expect(html).not.toContain('href="/admin/approvals"');
 });
 it('shares the same live shell trigger and sidebar state without changing access filters',()=>{
   const shell=readFileSync('app/components/workspace/TopWorkspaceShell.tsx','utf8');
   expect(shell).toContain('{herculesWorkspaceScope ? <HerculesAppSidebar');
   expect(shell).toContain('collapsed={herculesSidebarCollapsed} mobileOpen={herculesSidebarMobileOpen}');
   expect(shell).toContain('companyAdminNavigation={companySidebarScope}');
 });
});

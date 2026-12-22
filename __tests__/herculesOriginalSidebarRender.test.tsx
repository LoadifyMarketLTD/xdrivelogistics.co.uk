import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import HerculesWorkspaceShell from '../app/components/workspace/hercules/workspace-shell';
import type { WorkspaceNavGroup } from '../lib/workspaceRole';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('') }));
vi.mock('next/link', () => ({ default: ({href,children,prefetch: _prefetch,...props}: React.ComponentProps<'a'> & {prefetch?:boolean}) => <a href={href} {...props}>{children}</a> }));
const groups:WorkspaceNavGroup[]=[{id:'allowed',label:'Allowed',items:[
  {id:'dash',label:'Dashboard',href:'/admin'},
  {id:'loads',label:'Loads',href:'/admin/marketplace'},
  {id:'alert',label:'Action Centre',href:'/admin/action-centre'},
  {id:'jobs',label:'Jobs',href:'/admin/jobs'},
]}];
const common={role:'company_admin',groups,ready:true,pathname:'/admin/marketplace',homeHref:'/admin',companyAdminNavigation:true,roleLabel:'Company Admin',companyName:'Verified XDrive company',
  account:'ops.team@example.test',alertsHref:'/admin/notifications',messagesHref:'/admin/messages',unread:3,
  actions:[{label:'POST LOAD',href:'/admin/post-load',primary:true}],onNavigate:()=>{},onPrefetch:()=>{},onSignOut:()=>{}};
const page=<p>PAGE CONTENT</p>;
describe('original Hercules workspace shell',()=>{
  it('renders the original sidebar, logos, verified identity and real authorized routes',()=>{
    const html=renderToStaticMarkup(<HerculesWorkspaceShell {...common}>{page}</HerculesWorkspaceShell>);
    for(const value of ['data-slot="sidebar-wrapper"','data-hercules-original-sidebar="true"','data-sidebar="header"','data-sidebar="content"','data-sidebar="group"','data-sidebar="group-label"','data-sidebar="menu"','data-sidebar="menu-item"','data-sidebar="menu-button"','/brand/xdrive-logo-on-navy.png','/brand/xdrive-mark-circle.png','Verified XDrive company','Freight exchange','Find loads','aria-current="page"'])expect(html).toContain(value);
    expect(html).not.toMatch(/Switch demo workspace|Demonstration mode|Simulated operations|\/coverage|\/integrations|\/admin\/approvals/);
  });
  it('gives every role a sidebar trigger, notifications, messages and an account menu in the top bar',()=>{
    const html=renderToStaticMarkup(<HerculesWorkspaceShell {...common}>{page}</HerculesWorkspaceShell>);
    for(const value of ['data-slot="sidebar-trigger"','Toggle Sidebar','aria-label="Notifications, 3 unread"','aria-label="Open messenger"','aria-label="Account menu"','POST LOAD'])expect(html).toContain(value);
    expect(renderToStaticMarkup(<HerculesWorkspaceShell {...common} unread={null}>{page}</HerculesWorkspaceShell>)).toContain('unread count unavailable');
  });
  it('never wraps page content in the original stylesheet scope',()=>{
    const html=renderToStaticMarkup(<HerculesWorkspaceShell {...common}>{page}</HerculesWorkspaceShell>);
    const stack:boolean[]=[];let inside:boolean|null=null;
    for(const token of html.matchAll(/<(\/?)([a-z0-9]+)([^>]*?)(\/?)>|PAGE CONTENT/g)){
      if(token[0]==='PAGE CONTENT'){inside=stack.includes(true);continue;}
      if(token[1])stack.pop();
      else if(!token[4]&&!['img','input','br','hr'].includes(token[2]))stack.push(token[3].includes('hercules-original-surface'));
    }
    expect(inside).toBe(false);
  });
  it('renders no navigation for a role without authorized links',()=>{
    const html=renderToStaticMarkup(<HerculesWorkspaceShell {...common} groups={[]}>{page}</HerculesWorkspaceShell>);
    expect(html).not.toContain('data-sidebar="menu-button"');
    expect(html).not.toContain('quick navigation');
  });
  it('keeps the original phone sheet, icon rail and keyboard shortcut',()=>{
    const source=readFileSync('app/components/workspace/hercules/original/components/ui/sidebar.tsx','utf8');
    for(const value of ['<Sheet open={openMobile}','<SheetTitle>Sidebar</SheetTitle>','SIDEBAR_KEYBOARD_SHORTCUT = "b"','group-data-[collapsible=icon]:w-(--sidebar-width-icon)'])expect(source).toContain(value);
  });
});

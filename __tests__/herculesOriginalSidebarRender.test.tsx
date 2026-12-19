import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import AppSidebar from '../app/components/workspace/hercules/app-sidebar';
import { SidebarTrigger } from '../app/components/workspace/hercules/sidebar';
import type { WorkspaceNavGroup } from '../lib/workspaceRole';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('') }));
vi.mock('next/link', () => ({ default: ({href,children,prefetch: _prefetch,...props}: React.ComponentProps<'a'> & {prefetch?:boolean}) => <a href={href} {...props}>{children}</a> }));
const groups:WorkspaceNavGroup[]=[{id:'allowed',label:'Allowed',items:[
  {id:'dash',label:'Dashboard',href:'/admin'},
  {id:'loads',label:'Loads',href:'/admin/marketplace'},
  {id:'alert',label:'Action Centre',href:'/admin/action-centre'},
  {id:'jobs',label:'Jobs',href:'/admin/jobs'},
]}];
const common={groups,ready:true,pathname:'/admin/marketplace',companyName:'Verified XDrive company',collapsed:false,mobileOpen:false,onCloseMobile:()=>{},onPrefetch:()=>{},unreadCount:3};
describe('rendered original Hercules sidebar',()=>{
  it('renders original primitives, logos, verified identity and real authorized routes',()=>{
    const html=renderToStaticMarkup(<AppSidebar {...common}/>);
    for(const value of ['data-hercules-original-sidebar="true"','data-sidebar="header"','data-sidebar="content"','data-sidebar="group"','data-sidebar="group-label"','data-sidebar="menu"','data-sidebar="menu-item"','data-sidebar="menu-button"','/brand/xdrive-logo-on-navy.png','/brand/xdrive-mark-circle.png','Verified XDrive company','Freight exchange','Find loads','aria-current="page"'])expect(html).toContain(value);
    expect(html).not.toContain('aria-label="3 unread"');
    expect(html).not.toMatch(/Switch demo workspace|Demonstration mode|\/coverage|\/integrations|\/admin\/approvals/);
  });
  it('renders the collapsed rail and mobile dialog state without adding unauthorized links',()=>{
    const html=renderToStaticMarkup(<AppSidebar {...common} groups={[]} collapsed mobileOpen/>);
    expect(html).toContain('data-collapsible="icon"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('hercules-sidebar-backdrop');
    expect(html).not.toContain('data-sidebar="menu-button"');
  });
  it('exposes original trigger semantics to keyboard and screen readers',()=>{
    const html=renderToStaticMarkup(<SidebarTrigger mobile expanded={false} onClick={()=>{}}/>);
    expect(html).toContain('aria-controls="hercules-company-sidebar"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Toggle workspace navigation');
  });
});

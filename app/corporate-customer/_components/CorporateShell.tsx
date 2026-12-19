'use client';
import './hercules-original-scoped.css';
import type { ReactNode } from 'react';
import { useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { PanelLeft } from 'lucide-react';
import AppSidebar from '../../admin/_hercules/app-sidebar';
import { corporateNavigation } from './navigation';
import type { WorkspaceNavGroup } from '../../../lib/workspaceRole';
const groups: WorkspaceNavGroup[] = [{id:'overview',label:'Overview',items:corporateNavigation.slice(0,1).map(([label,href])=>({id:'dashboard',label,href}))},{id:'transport',label:'Transport',items:corporateNavigation.slice(1,7).map(([label,href])=>({id:href.split('/').pop()!,label,href}))},{id:'account',label:'Account',items:corporateNavigation.slice(7).map(([label,href])=>({id:href.split('/').pop()!,label,href}))}];
export default function CorporateShell({children}: {children: ReactNode}) {
 const pathname=usePathname(); const preview=pathname.startsWith("/visual-fixture/corporate-customer"); const routeFor=(href:string)=>preview?"/visual-fixture"+href:href;
 const [collapsed,setCollapsed]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const close=useCallback(()=>setMobileOpen(false),[]);
 return <div className="xdrive-operational-top-workspace min-h-screen bg-slate-50 text-slate-900"><div className="top-workspace-shell" data-hercules-workspace-shell="true" data-hercules-original-sidebar-shell="true"><div data-hercules-company-shell="true" className="flex min-h-screen" style={{display:'flex'}}><div className="hidden md:block" style={{width:collapsed?48:256,flexShrink:0}}><div className="fixed inset-y-0 flex flex-col [&>aside]:flex-1 [&>aside]:h-full" style={{width:collapsed?48:256}}><AppSidebar groups={groups} ready pathname={preview?pathname.replace("/visual-fixture",""):pathname} routeFor={routeFor} companyName="XDrive Logistics" workspaceLabel="Corporate Customer" homeHref="/corporate-customer" collapsed={collapsed} mobileOpen={false} onCloseMobile={close} onPrefetch={()=>{}}/></div></div><div className="md:hidden">{mobileOpen&&<AppSidebar groups={groups} ready pathname={preview?pathname.replace("/visual-fixture",""):pathname} routeFor={routeFor} companyName="XDrive Logistics" workspaceLabel="Corporate Customer" homeHref="/corporate-customer" collapsed={false} mobileOpen={mobileOpen} onCloseMobile={close} onPrefetch={()=>{}}/>}</div><main className="ccw-hercules min-w-0 flex-1"><header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-white px-4 md:px-6"><button type="button" className="hercules-sidebar-trigger-desktop" aria-label="Toggle sidebar" onClick={()=>setCollapsed(v=>!v)}><PanelLeft size={18}/></button><button type="button" className="hercules-sidebar-trigger-mobile" aria-label="Open navigation" onClick={()=>setMobileOpen(true)}><PanelLeft size={18}/></button><span className="h-5 border-l"/><span className="text-sm font-semibold">Corporate Customer</span><span className="hidden text-sm text-slate-500 sm:inline">Managed transport services</span></header><div className="grid gap-4 p-4 md:p-6">{children}</div></main></div></div></div>;
}
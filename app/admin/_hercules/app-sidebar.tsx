'use client';

// Direct adaptation of Hercules src/components/console/app-sidebar.tsx.
// Original header, navigation group/menu hierarchy, icon rail, badges and
// brand assets. Runtime identity/navigation are supplied by XDrive exclusively.
import Link from 'next/link';
import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  LayoutDashboard, Gauge, Map, Bell, MessagesSquare, PackageSearch, Handshake,
  ClipboardList, Truck, CalendarDays, Route, FileSignature, Users, CalendarRange,
  PoundSterling, FileCheck2, BarChart3, Settings, History, PackagePlus,
  ClipboardCheck, Network, FolderOpen, X, Ellipsis, type LucideIcon,
} from 'lucide-react';
import type { WorkspaceNavGroup } from '../../../lib/workspaceRole';
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from './sidebar';
import { herculesCompanyNav, herculesActiveHref, herculesContextLinks } from './app-sidebar-navigation';
import './app-sidebar.css';

const icons: Record<string,LucideIcon> = {
  dashboard:LayoutDashboard, command:Gauge, map:Map, alerts:Bell, messages:MessagesSquare,
  find:PackageSearch, loads:Handshake, quotes:ClipboardList, jobs:Truck, diary:CalendarDays,
  tracking:Route, pod:FileSignature, fleet:Users, availability:CalendarRange, finance:PoundSterling,
  compliance:FileCheck2, analytics:BarChart3, settings:Settings, history:History, post:PackagePlus,
  won:ClipboardCheck, directory:Users, network:Network, other:FolderOpen,
};
type Props = {
  groups: WorkspaceNavGroup[]; ready: boolean; pathname: string; companyName: string; workspaceLabel?: string; homeHref?: string;
  collapsed: boolean; mobileOpen: boolean; onCloseMobile: () => void;
  onPrefetch: (href: string) => void; routeFor?: (href: string) => string; unreadCount?: number;
};
function AppSidebarContent({ groups, ready, pathname, companyName, collapsed, mobileOpen, onCloseMobile,
  onPrefetch, routeFor, search, workspaceLabel = "Company Admin", homeHref = "/admin" }: Props & { search: string }) {
  const company = workspaceLabel === "Company Admin";
  const visibleGroups = company ? herculesCompanyNav(groups) : groups.map(group => ({label:group.label,items:group.items.map(item=>({...item,herculesIcon: /dashboard|home/i.test(item.id) ? "dashboard" : /job|booking/i.test(item.id) ? "jobs" : /diary/i.test(item.id) ? "diary" : /quote/i.test(item.id) ? "quotes" : /load/i.test(item.id) ? "loads" : /message/i.test(item.id) ? "messages" : /fleet|driver/i.test(item.id) ? "fleet" : /finance|invoice/i.test(item.id) ? "finance" : /setting/i.test(item.id) ? "settings" : "other"}))}));
  const activeTo = company ? herculesActiveHref(groups, pathname, search) : visibleGroups.flatMap(group=>group.items).filter(item=>pathname===item.href || (item.href!==homeHref && pathname.startsWith(item.href+"/"))).sort((a,b)=>b.href.length-a.href.length)[0]?.href;
  // Notification unread counts are not the original operational alert count.
  // Only a semantically valid live source may populate a sidebar badge.
  const badges: Partial<Record<string, number>> = {};
  useEffect(() => {
    if (!mobileOpen) return;
    const media = window.matchMedia('(max-width: 767px)');
    if (!media.matches) { onCloseMobile(); return; }
    const sidebar = document.getElementById('hercules-company-sidebar');
    if (!sidebar) return;
    const trigger = document.querySelector<HTMLButtonElement>('.hercules-sidebar-trigger-mobile');
    const close = sidebar.querySelector<HTMLButtonElement>('.hercules-sidebar-close');
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close?.focus({preventScroll:true});
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseMobile(); return; }
      if (event.key !== 'Tab') return;
      const focusable = [...sidebar.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')].filter(node=>node.getClientRects().length);
      const first = focusable[0], last = focusable[focusable.length-1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    const onResize = () => { if (!media.matches) onCloseMobile(); };
    document.addEventListener('keydown', onKey);
    media.addEventListener('change',onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      media.removeEventListener('change',onResize);
      document.body.style.overflow = oldOverflow;
      if (media.matches && trigger?.isConnected) trigger.focus({preventScroll:true});
    };
  }, [mobileOpen,onCloseMobile]);

  return (
    <>
    {mobileOpen&&<button className="hercules-sidebar-backdrop" type="button" aria-hidden="true" tabIndex={-1} onClick={onCloseMobile}/>}
    <Sidebar id="hercules-company-sidebar" data-collapsed={collapsed} data-mobile-open={mobileOpen}
      role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen||undefined} data-collapsible={collapsed?'icon':undefined} aria-label={workspaceLabel+" workspace sidebar"}>
      <SidebarHeader>
        <Link href={routeFor?.(homeHref)??homeHref} prefetch={false} className="hercules-sidebar-brand"
          aria-label="XDrive Logistics dashboard" onClick={onCloseMobile}>
          {/* Original Hercules assets, not a stretched XDrive wordmark. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/xdrive-logo-on-navy.png" alt="XDrive Logistics" width={440} height={121} className="hercules-sidebar-logo"/>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/xdrive-mark-circle.png" alt="XDrive" width={128} height={128} className="hercules-sidebar-mark"/>
        </Link>
        <button type="button" className="hercules-sidebar-close" aria-label="Close workspace navigation" onClick={onCloseMobile}><X size={20}/></button>
        {/* Original WorkspaceSwitcher appearance; no prototype role-switch action. */}
        <div className="hercules-sidebar-workspace" data-hercules-workspace-identity aria-label={workspaceLabel+" - "+companyName}>
          <span aria-hidden="true" className="hercules-sidebar-initials">{workspaceLabel.split(/\s+/).map(word=>word[0]).join("").slice(0,2).toUpperCase()}</span>
          <span className="hercules-sidebar-actor"><strong>{workspaceLabel}</strong><small title={companyName}>{companyName}</small></span>
        </div>
      </SidebarHeader>
      <SidebarContent aria-label={workspaceLabel+" navigation"} aria-busy={!ready}>
        {visibleGroups.map(group => (
          <SidebarGroup key={group.label} aria-label={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(item => {
                  const badge = badges[item.href];
                  const Icon = icons[item.herculesIcon]??FolderOpen;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton isActive={activeTo===item.href} tooltip={item.label}
                        href={routeFor?.(item.href)??item.href} prefetch={false}
                        onPointerEnter={()=>onPrefetch(item.href)} onFocus={()=>onPrefetch(item.href)} onClick={onCloseMobile}>
                        <Icon aria-hidden="true"/>
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {typeof badge==='number'&&badge>0?<SidebarMenuBadge aria-label={badge+' unread'}>{badge>99?'99+':badge}</SidebarMenuBadge>:null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {/* The original demo-only footer is deliberately not transferred. */}
    </Sidebar>
    </>
  );
}
function AppSidebarWithSearch(props: Props) {
  const search = useSearchParams();
  return <AppSidebarContent {...props} search={search.toString()}/>;
}
export default function AppSidebar(props: Props) {
  return <Suspense fallback={<AppSidebarContent {...props} search=""/>}><AppSidebarWithSearch {...props}/></Suspense>;
}

/** Contextual links retain XDrive-only actions without recreating the legacy sidebar. */
export function HerculesContextLinks({groups,pathname,onPrefetch}:{groups:WorkspaceNavGroup[];pathname:string;onPrefetch:(href:string)=>void}) {
 return <Suspense fallback={null}><ContextLinksWithSearch groups={groups} pathname={pathname} onPrefetch={onPrefetch}/></Suspense>;
}
function ContextLinksWithSearch({groups,pathname,onPrefetch}:{groups:WorkspaceNavGroup[];pathname:string;onPrefetch:(href:string)=>void}) {
 const search=useSearchParams();
 const links=herculesContextLinks(groups,pathname,search.toString());
 if(!links.length)return null;
 return <div className="hercules-contextual-tools"><details><summary aria-label="Page tools" title="Additional page actions"><Ellipsis size={18} aria-hidden="true"/></summary><nav aria-label="Additional page actions">{links.map(item=><Link key={item.href} href={item.href} prefetch={false} onFocus={()=>onPrefetch(item.href)} onPointerEnter={()=>onPrefetch(item.href)} onClick={event=>event.currentTarget.closest('details')?.removeAttribute('open')}>{item.label}</Link>)}</nav></details></div>;
}

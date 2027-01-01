"use client";

// Original src/components/console/app-sidebar.tsx. Navigation, identity and
// permissions come from XDrive; the demo role switch and demo footer do not.
import Link from "next/link";
import {
  BadgeCheck, Building2, HeartPulse, IdCard, SearchCode, ShieldCheck, ScrollText, BarChart3, Bell, CalendarDays, CalendarRange, ClipboardCheck, ClipboardList, FileCheck2, FileSignature, FolderOpen, Gauge,
  Handshake, History, LayoutDashboard, ListChecks, Map, MessagesSquare, Network, PackagePlus, PackageSearch, PlugZap,
  PoundSterling, Route as RouteIcon, Settings, Truck, Users, type LucideIcon,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "../ui/sidebar";
import type { HerculesNavGroup } from "../../../app-sidebar-navigation";

export const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, command: Gauge, map: Map, alerts: Bell, messages: MessagesSquare, find: PackageSearch,
  loads: Handshake, quotes: ClipboardList, jobs: Truck, diary: CalendarDays, tracking: RouteIcon, pod: FileSignature,
  fleet: Users, availability: CalendarRange, finance: PoundSterling, compliance: FileCheck2, analytics: BarChart3,
  settings: Settings, history: History, post: PackagePlus, won: ClipboardCheck, network: Network, coverage: ListChecks,
  integrations: PlugZap, other: FolderOpen, health: HeartPulse, companies: Building2, drivers: IdCard, identity: ShieldCheck, approvals: BadgeCheck, inspector: SearchCode, audit: ScrollText,
};

export type AppSidebarProps = {
  groups: HerculesNavGroup[];
  activeHref?: string;
  ready: boolean;
  homeHref: string;
  roleLabel: string;
  companyName: string;
  onPrefetch: (href: string) => void;
  routeFor?: (href: string) => string;
};

export default function AppSidebar({ groups, activeHref, ready, homeHref, roleLabel, companyName, onPrefetch, routeFor = (href) => href }: AppSidebarProps) {
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  const initials = roleLabel === "Company Admin" ? "AD" : roleLabel.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return (
    <Sidebar collapsible="icon" className="border-r-0" data-hercules-original-sidebar="true">
      <SidebarHeader className="gap-3 px-3 pt-4 pb-2">
        <Link href={routeFor(homeHref)} prefetch={false} onClick={close} className="flex items-center overflow-hidden" aria-label="XDrive Logistics dashboard">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/xdrive-logo-on-navy.png" alt="XDrive Logistics" width={440} height={121} className="h-10 w-auto group-data-[collapsible=icon]:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/xdrive-mark-circle.png" alt="XDrive" width={128} height={128} className="hidden size-8 rounded-full group-data-[collapsible=icon]:block" />
        </Link>
        {/* Original workspace switcher appearance; the signed-in role is fixed. */}
        <div data-hercules-workspace-identity className="flex w-full items-center gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-2.5 py-2 text-left">
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-md bg-xd-gold/90 text-[10px] font-bold text-white">{initials}</span>
          <span className="flex min-w-0 flex-1 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-xs font-semibold text-white">{roleLabel}</span>
            <span className="truncate text-[11px] text-sidebar-foreground/60" title={companyName}>{companyName}</span>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-0 pb-4" role="navigation" aria-label={`${roleLabel} navigation`} aria-busy={!ready}>
        {groups.map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="h-7 text-[10px] font-semibold tracking-[0.14em] text-sidebar-foreground/45 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = NAV_ICONS[item.herculesIcon] ?? FolderOpen;
                  const active = activeHref === item.href;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className="h-8 cursor-pointer text-sidebar-foreground/80 hover:text-white data-active:bg-sidebar-accent data-active:font-medium data-active:text-white data-active:shadow-[inset_2px_0_0_var(--sidebar-primary)]"
                      >
                        <Link
                          href={routeFor(item.href)}
                          prefetch={false}
                          aria-current={active ? "page" : undefined}
                          onClick={close}
                          onFocus={() => onPrefetch(item.href)}
                          onPointerEnter={() => onPrefetch(item.href)}
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}

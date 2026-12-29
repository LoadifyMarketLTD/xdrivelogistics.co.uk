import { Link, useLocation } from "@tanstack/react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { navFor, navItemForPath } from "@/lib/site.ts";
import WorkspaceSwitcher from "./workspace-switcher.tsx";

export default function AppSidebar() {
  const { pathname } = useLocation();
  const { index, actor, data } = useOps();
  const { setOpenMobile } = useSidebar();
  const activeTo = navItemForPath(pathname)?.to;
  const badges: Partial<Record<string, number>> = {
    "/alerts": index.openAlerts.length,
    "/compliance": index.docsExpiring.length,
    "/messenger": index.unreadConversations.length,
    "/jobs": actor.role === "company_driver" ? data.jobs.filter((j) => j.status === "assigned").length : index.awaitingDriver.length,
    "/admin/approvals": actor.role === "super_admin" ? data.documents.filter((d) => d.status === "in_review").length + data.companies.filter((c) => c.verification === "pending").length : 0,
  };

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="gap-3 px-3 pt-4 pb-2">
        <Link to="/dashboard" className="flex items-center overflow-hidden" aria-label="XDrive Logistics dashboard">
          <img src="/brand/xdrive-logo-on-navy.png" alt="XDrive Logistics" width={440} height={121} className="h-10 w-auto group-data-[collapsible=icon]:hidden" />
          <img src="/brand/xdrive-mark-circle.png" alt="XDrive" width={128} height={128} className="hidden size-8 rounded-full group-data-[collapsible=icon]:block" />
        </Link>
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent className="gap-0 pb-4">
        {navFor(actor.role).map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="h-7 text-[10px] font-semibold tracking-[0.14em] text-sidebar-foreground/45 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const badge = badges[item.to];
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        isActive={activeTo === item.to}
                        tooltip={item.label}
                        className="h-8 cursor-pointer text-sidebar-foreground/80 hover:text-white data-active:bg-sidebar-accent data-active:font-medium data-active:text-white data-active:shadow-[inset_2px_0_0_var(--sidebar-primary)]"
                        render={<Link to={item.to} onClick={() => setOpenMobile(false)} />}
                      >
                        <item.icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {badge ? (
                        <SidebarMenuBadge className="rounded-full bg-xd-gold px-1.5 text-[10px] text-white">{badge}</SidebarMenuBadge>
                      ) : null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-3 group-data-[collapsible=icon]:hidden">
        <div className="rounded-lg bg-sidebar-accent/70 p-3 text-[11px] leading-relaxed text-sidebar-foreground/70">
          <span className="font-semibold text-xd-warning">Demonstration mode.</span> All records are generated and isolated from XDrive production systems.
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

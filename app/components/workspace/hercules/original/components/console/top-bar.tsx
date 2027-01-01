"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, Ellipsis, LogOut, MessagesSquare } from "lucide-react";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Button } from "../ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { Separator } from "../ui/separator";
import { SidebarTrigger } from "../ui/sidebar";
import { cn } from "../../lib/utils";

export type TopBarAction = { label: string; href: string; primary?: boolean };
export type TopBarProps = {
  roleLabel: string;
  companyName: string;
  account: string;
  alertsHref?: string;
  leadingTools?: ReactNode;
  accountStatus?: string;
  accountHref?: string;
  messagesHref?: string;
  /** null when the unread count could not be read. */
  unread: number | null;
  /** XDrive commercial actions the original demo did not have. */
  actions: TopBarAction[];
  pageTools: { label: string; href: string }[];
  onNavigate: (href: string) => void;
  onPrefetch: (href: string) => void;
  onSignOut: () => void;
};

function CountLink({ to, label, count, icon: Icon, tone }: { to: string; label: string; count: number; icon: typeof Bell; tone: string }) {
  return (
    <Link href={to} prefetch={false} aria-label={label} className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors hover:text-foreground">
      <Icon className="size-4" />
      {count > 0 ? (
        <span className={cn("absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white", tone)}>{count > 99 ? "99+" : count}</span>
      ) : null}
    </Link>
  );
}

export default function TopBar(p: TopBarProps) {
  const initials = p.account.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  const alertsLabel = p.unread === null ? "Notifications, unread count unavailable" : p.unread > 0 ? `Notifications, ${p.unread} unread` : "Notifications";
  return (
    <header data-hercules-topbar="true" className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6">
      <SidebarTrigger className="-ml-1 cursor-pointer" />
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-semibold">{p.roleLabel}</span>
        <span className="hidden truncate text-sm text-muted-foreground sm:inline">· {p.companyName}</span>
      </div>
      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2 md:gap-3">
        {p.leadingTools}
        <div className="hidden items-center gap-2 lg:flex">
          {p.pageTools.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Page tools" title="Page tools"><Ellipsis /></Button>} />
              <DropdownMenuContent align="end" className="w-64">
                {p.pageTools.map((item) => (
                  <DropdownMenuItem key={item.href} className="cursor-pointer" onFocus={() => p.onPrefetch(item.href)} onClick={() => p.onNavigate(item.href)}>{item.label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {p.actions.map((action) => (
            <Button key={action.label} size="sm" variant={action.primary ? "default" : "secondary"} onClick={() => p.onNavigate(action.href)}>{action.label}</Button>
          ))}
        </div>
        {p.messagesHref ? <CountLink to={p.messagesHref} label="Open messenger" count={0} icon={MessagesSquare} tone="bg-xd-gold" /> : null}
        {p.alertsHref ? <CountLink to={p.alertsHref} label={alertsLabel} count={p.unread ?? 0} icon={Bell} tone="bg-xd-danger" /> : null}
        <DropdownMenu>
          <DropdownMenuTrigger className="shrink-0 cursor-pointer rounded-full" aria-label="Account menu">
            <Avatar className="size-9 ring-2 ring-primary/15">
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials || "XD"}</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="flex flex-col">
              <span className="truncate text-sm font-medium text-foreground">{p.account}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">{p.companyName}</span>
              <span className="truncate pt-1 text-xs font-normal text-muted-foreground">{p.roleLabel}</span>
              {p.accountStatus ? <span className="truncate text-xs font-normal text-muted-foreground">{p.accountStatus}</span> : null}
            </DropdownMenuLabel>
            {/* The original compact bar also applies at tablet widths with a sidebar; all real actions remain available here. */}
            {p.actions.length + p.pageTools.length ? (
              <DropdownMenuGroup className="lg:hidden">
                <DropdownMenuSeparator />
                {[...p.actions, ...p.pageTools].map((item) => (
                  <DropdownMenuItem key={item.label + item.href} className="cursor-pointer" onClick={() => p.onNavigate(item.href)}>{item.label}</DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ) : null}
            <DropdownMenuSeparator />
            {p.accountHref ? <DropdownMenuItem className="cursor-pointer" onClick={() => p.onNavigate(p.accountHref!)}>My account</DropdownMenuItem> : null}
            <DropdownMenuItem className="cursor-pointer" onClick={p.onSignOut}>
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

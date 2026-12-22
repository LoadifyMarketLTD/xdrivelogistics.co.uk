import { Link } from "@tanstack/react-router";
import { Bell, LogOut, MessagesSquare } from "lucide-react";
import DemoBadge from "@/components/demo-badge.tsx";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { SidebarTrigger } from "@/components/ui/sidebar.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { useOps } from "@/hooks/use-ops.ts";
import { formatDayLong } from "@/lib/format.ts";
import { ROLES } from "@/domain/roles.ts";
import { cn } from "@/lib/utils.ts";

function CountLink({ to, label, count, icon: Icon }: { to: "/alerts" | "/messenger"; label: string; count: number; icon: typeof Bell }) {
  return (
    <Link
      to={to}
      className="relative flex size-9 cursor-pointer items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors hover:text-foreground"
      aria-label={label}
    >
      <Icon className="size-4" />
      {count > 0 ? (
        <span className={cn("absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white", to === "/alerts" ? "bg-xd-danger" : "bg-xd-gold")}>
          {count}
        </span>
      ) : null}
    </Link>
  );
}

export default function TopBar() {
  const { user, signOut } = useAuth();
  const { index, anchor, actor, me } = useOps();
  const name = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email : "";
  const initials = name
    .split(/\s|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const critical = index.openAlerts.filter((a) => a.severity === "critical").length;

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6">
      <SidebarTrigger className="-ml-1 cursor-pointer" />
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-semibold">{ROLES[actor.role].label}</span>
        <span className="hidden truncate text-sm text-muted-foreground sm:inline">· {me}</span>
        <DemoBadge className="max-sm:hidden" />
      </div>
      <div className="ml-auto flex items-center gap-2 md:gap-3">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground xl:flex">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-xd-warning opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-xd-warning" />
          </span>
          Simulated operations · {formatDayLong(new Date(anchor).toISOString())}
        </div>
        <CountLink to="/messenger" label="Open messenger" count={index.unreadConversations.length} icon={MessagesSquare} />
        <CountLink to="/alerts" label="Open alerts" count={critical} icon={Bell} />
        <DropdownMenu>
          <DropdownMenuTrigger className="cursor-pointer rounded-full" aria-label="Account menu">
            <Avatar className="size-9 ring-2 ring-primary/15">
              {user?.profilePictureUrl ? <AvatarImage src={user.profilePictureUrl} alt={name} /> : null}
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials || "XD"}</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex flex-col">
                <span className="truncate text-sm font-medium text-foreground">{name}</span>
                <span className="truncate text-xs font-normal text-muted-foreground">Signed in with Hercules Auth</span>
                <span className="truncate pt-1 text-xs font-normal text-muted-foreground">
                  Acting as {ROLES[actor.role].label} (demo persona)
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="cursor-pointer" onClick={() => void signOut({ returnTo: "/" })}>
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

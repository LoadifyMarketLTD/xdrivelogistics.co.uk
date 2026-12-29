import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronsUpDown, FlaskConical } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ROLE_ORDER, ROLES, type Role } from "@/domain/roles.ts";
import { cn } from "@/lib/utils.ts";

/** Landing page for each workspace after switching. */
const HOME: Record<Role, "/dashboard" | "/admin"> = {
  company_admin: "/dashboard",
  fleet_manager: "/dashboard",
  owner_driver: "/dashboard",
  dispatcher: "/dashboard",
  broker: "/dashboard",
  customer: "/dashboard",
  company_driver: "/dashboard",
  super_admin: "/admin",
};

/**
 * Prototype-only workspace switcher. It changes which demo persona is acting,
 * not who is signed in: there is no second login system.
 */
export default function WorkspaceSwitcher({ className }: { className?: string }) {
  const { actor, me, setRole } = useOps();
  const navigate = useNavigate();
  const meta = ROLES[actor.role];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-2.5 py-2 text-left transition-colors hover:bg-sidebar-accent",
          className,
        )}
        aria-label="Switch demo workspace"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-xd-gold/90 text-[10px] font-bold text-white">
          {meta.short.slice(0, 2).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight group-data-[collapsible=icon]:hidden">
          <span className="truncate text-xs font-semibold text-white">{meta.label}</span>
          <span className="truncate text-[11px] text-sidebar-foreground/60">{me}</span>
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-sidebar-foreground/50 group-data-[collapsible=icon]:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-start gap-2 text-xs font-normal text-muted-foreground">
            <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-[#8A5A00]" />
            Demo workspaces. Switching changes the acting persona, not your sign-in.
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {ROLE_ORDER.map((role) => {
            const r = ROLES[role];
            return (
              <DropdownMenuItem
                key={role}
                className="cursor-pointer items-start gap-2.5 py-2"
                onClick={() => {
                  setRole(role);
                  void navigate({ to: HOME[role] });
                }}
              >
                <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center", actor.role !== role && "invisible")}>
                  <Check className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">
                    {r.label}
                    {role === "super_admin" ? <span className="ml-1.5 text-[10px] font-semibold text-[#8A5A00] uppercase">Governance</span> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">{r.description}</span>
                </span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

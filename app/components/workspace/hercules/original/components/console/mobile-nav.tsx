"use client";

import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { cn } from "../../lib/utils";
import type { HerculesNavItem } from "../../../app-sidebar-navigation";
import { NAV_ICONS } from "./app-sidebar";

const COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

/** One-handed bottom navigation with each workspace's four core modules. */
export default function MobileNav({ items, activeHref, label, routeFor = (href) => href }: { items: HerculesNavItem[]; activeHref?: string; label: string; routeFor?: (href: string) => string }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className={cn("fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden", COLS[items.length])}>
      {items.map((i) => {
        const Icon = NAV_ICONS[i.herculesIcon] ?? FolderOpen;
        const active = activeHref === i.href;
        return (
          <Link
            key={i.href}
            href={routeFor(i.href)}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn("flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-primary" : "text-muted-foreground")}
          >
            <Icon className="size-5" aria-hidden="true" />
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

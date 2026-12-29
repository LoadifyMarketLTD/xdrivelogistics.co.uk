import { Link, useLocation } from "@tanstack/react-router";
import { useOps } from "@/hooks/use-ops.ts";
import { mobileNavFor, navItemForPath } from "@/lib/site.ts";
import { cn } from "@/lib/utils.ts";

const COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

/** One-handed bottom navigation with each workspace's four core modules. */
export default function MobileNav() {
  const { actor } = useOps();
  const { pathname } = useLocation();
  const active = navItemForPath(pathname)?.to;
  const items = mobileNavFor(actor.role);
  if (items.length === 0) return null;
  return (
    <nav className={cn("fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden", COLS[items.length])}>
      {items.map((i) => (
        <Link
          key={i.to}
          to={i.to}
          className={cn(
            "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium",
            active === i.to ? "text-primary" : "text-muted-foreground",
          )}
        >
          <i.icon className="size-5" />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

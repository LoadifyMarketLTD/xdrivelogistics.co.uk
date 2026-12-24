import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

/** Label/value tile used across the 360 inspectors. */
export function Fact({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-lg border p-2.5", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="truncate pt-0.5 text-sm font-medium">{value}</div>
    </div>
  );
}

/** Compact section heading inside inspectors. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h3>;
}

/** Bordered list for linked records; shows an honest empty line. */
export function RecordList<T>({ items, empty, render }: { items: T[]; empty: string; render: (item: T) => ReactNode }) {
  if (items.length === 0) return <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">{empty}</p>;
  return <ul className="divide-y rounded-lg border">{items.map(render)}</ul>;
}

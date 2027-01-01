import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "./ui/input";
import { cn } from "../lib/utils";

export type FilterOption<V extends string> = { value: V; label: string; count?: number | null };

/** Search box plus segmented filter chips that sit above a data table. */
export default function TableToolbar<V extends string>({
  search,
  onSearch,
  placeholder = "Search…",
  filters,
  value,
  onChange,
  children,
  stacked = false,
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder?: string;
  filters?: FilterOption<V>[];
  value?: V;
  onChange?: (value: V) => void;
  children?: ReactNode;
  /** Always stack filters above search (for narrow side panels). */
  stacked?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b px-4 py-3",
        !stacked && "lg:flex-row lg:items-center lg:justify-between",
      )}
    >
      {filters?.length ? (
        <div role="group" aria-label="Filter records" className="-mx-1 flex gap-1 overflow-x-auto px-1">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => onChange?.(f.value)}
              disabled={!onChange}
              aria-pressed={value === f.value}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                value === f.value
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
              {f.count != null ? (
                <span className={cn("tabular-nums", value === f.value ? "opacity-70" : "opacity-60")}>{f.count}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <div />
      )}
      {/* Wraps so extra controls never squeeze the search box on phones. */}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <div className={cn("relative w-full min-w-48 flex-1", !stacked && "lg:w-72 lg:flex-none")}>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} aria-label={placeholder.replace(/(?:…|\.+)$/, "")} type="search" className="h-8 pl-8" />
        </div>
      </div>
    </div>
  );
}

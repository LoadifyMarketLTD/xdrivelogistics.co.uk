import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import StatusBadge from "@/components/status-badge.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { formatDateTime, formatTime, plural } from "@/lib/format.ts";
import { JOB_STATUS } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { Job } from "@/domain/types.ts";

/** Compact operational card list of jobs, used on dashboards. */
export default function JobList({
  jobs,
  onOpen,
  empty,
  trailing,
}: {
  jobs: Job[];
  onOpen: (id: string) => void;
  empty: string;
  trailing?: (job: Job) => ReactNode;
}) {
  const { index } = useOps();
  if (jobs.length === 0) return <p className="p-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {jobs.map((j) => {
        const driver = j.driverId ? index.driverById.get(j.driverId) : undefined;
        return (
          <li key={j.id} className="flex items-center transition-colors hover:bg-muted/40">
            {/* The trailing action sits beside the open button, never inside it: nested buttons are invalid HTML. */}
            <button type="button" onClick={() => onOpen(j.id)} className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-4 text-left", !trailing && "pr-4")}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-muted-foreground">{j.reference}</span>
                  <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
                </div>
                <p className="truncate pt-0.5 text-sm font-medium">
                  {j.origin.city} → {j.destination.city}
                  {j.stops.length > 2 ? <span className="text-xs font-normal text-muted-foreground"> · {plural(j.stops.length - 1, "drop")}</span> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatDateTime(j.collectionAt)} · {driver?.name ?? "No driver"} · ETA {formatTime(j.etaAt)}
                </p>
              </div>
              {trailing ? null : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
            </button>
            {trailing ? <span className="shrink-0 pr-4 pl-3">{trailing(j)}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

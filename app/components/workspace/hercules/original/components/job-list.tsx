import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import StatusBadge from "./status-badge";

import { formatDateTime, formatTime, plural } from "../lib/format";
import type {Tone} from "../lib/status";
import { cn } from "../lib/utils";
export type DashboardJob = {id:string;reference:string;statusLabel:string;tone:Tone;origin:string;destination:string;collectionAt:string|null;driverName:string|null;etaAt:string|null;dropCount:number|null};

/** Compact operational card list of jobs, used on dashboards. */
export default function JobList({
  jobs,
  onOpen,
  empty,
  trailing,
}: {
  jobs: DashboardJob[];
  onOpen: (id: string) => void;
  empty: string;
  trailing?: (job: DashboardJob) => ReactNode;
}) {

  if (jobs.length === 0) return <p className="p-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {jobs.map((j) => {

        return (
          <li key={j.id} className="flex items-center transition-colors hover:bg-muted/40">
            {/* The trailing action sits beside the open button, never inside it: nested buttons are invalid HTML. */}
            <button type="button" onClick={() => onOpen(j.id)} className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-4 text-left", !trailing && "pr-4")}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words font-mono text-xs font-semibold text-muted-foreground">{j.reference}</span>
                  <StatusBadge tone={j.tone}>{j.statusLabel}</StatusBadge>
                </div>
                <p className="whitespace-normal break-words pt-0.5 text-sm font-medium">
                  {j.origin} → {j.destination}
                  {j.dropCount !== null && j.dropCount > 1 ? <span className="text-xs font-normal text-muted-foreground"> · {plural(j.dropCount!, "drop")}</span> : null}
                </p>
                <p className="whitespace-normal break-words text-xs text-muted-foreground">
                  {j.collectionAt && Number.isFinite(Date.parse(j.collectionAt)) ? formatDateTime(j.collectionAt) : "Collection time not recorded"} · {j.driverName ?? "No driver"} · ETA {j.etaAt && Number.isFinite(Date.parse(j.etaAt)) ? formatTime(j.etaAt) : "not recorded"}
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

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CircleDot, Clock, MapPin, PackageCheck, Truck } from "lucide-react";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatNumber, formatTime } from "@/lib/format.ts";
import { JOB_STATUS, LIVE_JOB_STATUSES } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { Job } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/tracking")({
  head: () => ({ meta: [{ title: "Tracking | XDrive Operations" }] }),
  component: TrackingPage,
});

const STAGES = [
  { label: "Accepted", icon: CircleDot, statuses: ["accepted"] },
  { label: "To collection", icon: Truck, statuses: ["to_collection", "at_collection"] },
  { label: "Loaded", icon: PackageCheck, statuses: ["collected"] },
  { label: "To delivery", icon: MapPin, statuses: ["in_transit", "at_delivery", "delayed"] },
  // Drops resolved but POD outstanding is not delivered (D1).
  { label: "POD due", icon: CircleDot, statuses: ["pod_pending"] },
  { label: "Delivered", icon: PackageCheck, statuses: ["delivered"] },
] as const satisfies ReadonlyArray<{ label: string; icon: unknown; statuses: readonly Job["status"][] }>;

function stageIndex(job: Job) {
  return STAGES.findIndex((s) => (s.statuses as readonly Job["status"][]).includes(job.status));
}

function TrackingPage() {
  const { data, index } = useOps();
  const [search, setSearch] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const live = data.jobs.filter((j) => LIVE_JOB_STATUSES.includes(j.status));
  const rows = live
    .filter((j) => matches(search, j.reference, j.customer, j.origin.city, j.destination.city))
    .sort((a, b) => Number(b.status === "delayed") - Number(a.status === "delayed") || a.etaAt.localeCompare(b.etaAt));
  const late = live.filter((j) => j.status === "delayed");
  const avgDelay = late.length
    ? late.reduce((s, j) => s + (Date.parse(j.etaAt) - Date.parse(j.deliveryAt)), 0) / late.length / 60_000
    : 0;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title="Collection and Delivery Tracking"
        description="Milestone tracking for every live consignment, from dispatch to signed delivery."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Awaiting collection" value={formatNumber(live.filter((j) => j.status === "to_collection" || j.status === "at_collection").length)} icon={Truck} tone="info" />
        <KpiCard label="On the road" value={formatNumber(live.filter((j) => j.status === "in_transit" || j.status === "collected" || j.status === "at_delivery").length)} icon={MapPin} />
        <KpiCard label="Running late" value={formatNumber(late.length)} icon={Clock} tone="danger" />
        <KpiCard label="Avg delay" value={late.length ? `${Math.round(avgDelay)} min` : "None late"} icon={Clock} tone="warning" hint="Delayed jobs only" />
      </div>
      <Panel>
        <TableToolbar search={search} onSearch={setSearch} placeholder="Job, customer, city…" />
        <ul className="divide-y">
          {rows.map((j) => {
            const at = stageIndex(j);
            const vehicle = j.vehicleId ? index.vehicleById.get(j.vehicleId) : undefined;
            return (
              <li key={j.id}>
                <button
                  type="button"
                  onClick={() => setJobId(j.id)}
                  className="grid w-full cursor-pointer gap-4 px-4 py-4 text-left transition-colors hover:bg-muted/40 lg:grid-cols-[260px_1fr_140px] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{j.reference}</span>
                      <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
                    </div>
                    <p className="truncate pt-1 text-sm font-medium">{j.origin.city} → {j.destination.city}</p>
                    <p className="truncate text-xs text-muted-foreground">{j.customer} · {vehicle?.registration}</p>
                  </div>
                  <ol className="flex items-center">
                    {STAGES.map((s, i) => {
                      const done = i <= at;
                      const current = i === at;
                      const late = current && j.status === "delayed";
                      return (
                        <li key={s.label} className={cn("flex items-center", i < STAGES.length - 1 && "flex-1")}>
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "flex size-7 items-center justify-center rounded-full border-2 bg-card",
                                done ? "border-primary text-primary" : "border-border text-muted-foreground/50",
                                current && "bg-primary text-primary-foreground",
                                late && "border-xd-danger bg-xd-danger text-white",
                              )}
                            >
                              <s.icon className="size-3.5" />
                            </span>
                            <span className={cn("hidden text-[10px] whitespace-nowrap sm:block", done ? "text-foreground" : "text-muted-foreground")}>
                              {s.label}
                            </span>
                          </div>
                          {i < STAGES.length - 1 ? (
                            <span className={cn("mx-1 h-0.5 flex-1 rounded sm:mb-4", i < at ? "bg-primary" : "bg-border")} />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="lg:text-right">
                    <p className="text-xs text-muted-foreground">ETA</p>
                    <p className={cn("text-lg font-semibold tabular-nums", j.status === "delayed" && "text-xd-danger")}>{formatTime(j.etaAt)}</p>
                    {j.status === "delayed" ? (
                      <p className="text-xs text-xd-danger">booked {formatTime(j.deliveryAt)}</p>
                    ) : null}
                  </div>
                </button>
              </li>
            );
          })}
          {rows.length === 0 ? <li className="p-10 text-center text-sm text-muted-foreground">No live consignments match.</li> : null}
        </ul>
      </Panel>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}

import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import JobSheet from "@/components/job-sheet.tsx";
import OpsMap from "@/components/map/ops-map.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches } from "@/lib/collections.ts";
import { formatTime } from "@/lib/format.ts";
import { GPS_STATUS, JOB_STATUS, LIVE_JOB_STATUSES } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/_app/live-map")({
  head: () => ({ meta: [{ title: "Live map | XDrive Operations" }] }),
  component: LiveMapPage,
});

type Filter = "all" | "in_transit" | "to_collection" | "delayed";

function LiveMapPage() {
  const { data, index } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetJob, setSheetJob] = useState<string | null>(null);
  const [showDrivers, setShowDrivers] = useState(true);

  const live = useMemo(() => data.jobs.filter((j) => LIVE_JOB_STATUSES.includes(j.status)), [data.jobs]);
  const counts = countBy(live, (j) => j.status);
  const visible = live.filter((j) => {
    const statusOk =
      filter === "all" ||
      j.status === filter ||
      (filter === "in_transit" && j.status === "collected");
    const driver = j.driverId ? index.driverById.get(j.driverId) : undefined;
    return statusOk && matches(search, j.reference, j.origin.city, j.destination.city, driver?.name, j.carrier);
  });
  const available = data.drivers.filter((d) => d.status === "available");

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Overview"
        title="Live Operations Map"
        description="Vehicles on live jobs, their routes and status. Positions here are simulated from the job schedule and are never presented as real GPS. Stale and unavailable positions are flagged."
        actions={
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={showDrivers} onCheckedChange={setShowDrivers} />
            Show available drivers
          </label>
        }
      />
      <div className="grid min-h-[640px] overflow-hidden rounded-xl border bg-card lg:grid-cols-[380px_1fr]">
        <div className="flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
          <TableToolbar
            stacked
            search={search}
            onSearch={setSearch}
            placeholder="Job, city, driver…"
            value={filter}
            onChange={setFilter}
            filters={[
              { value: "all", label: "All", count: live.length },
              { value: "in_transit", label: "Moving", count: (counts.in_transit ?? 0) + (counts.collected ?? 0) },
              { value: "to_collection", label: "Collecting", count: counts.to_collection ?? 0 },
              { value: "delayed", label: "Delayed", count: counts.delayed ?? 0 },
            ]}
          />
          <div className="flex flex-wrap gap-x-3 gap-y-1 border-b bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
            <span>GPS key:</span>
            {(["demo", "stale", "unavailable"] as const).map((k) => (
              <StatusBadge key={k} tone={GPS_STATUS[k].tone} dot className="h-5 text-[10px]">{GPS_STATUS[k].label}</StatusBadge>
            ))}
          </div>
          <div className="max-h-[260px] flex-1 divide-y overflow-y-auto lg:max-h-[580px]">
            {visible.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No vehicles match this filter.</p>
            ) : (
              visible.map((j) => {
                const driver = j.driverId ? index.driverById.get(j.driverId) : undefined;
                const vehicle = j.vehicleId ? index.vehicleById.get(j.vehicleId) : undefined;
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setSelected(j.id)}
                    onDoubleClick={() => setSheetJob(j.id)}
                    className={cn(
                      "w-full cursor-pointer space-y-2 px-4 py-3 text-left transition-colors hover:bg-muted/50",
                      selected === j.id && "bg-accent/60 shadow-[inset_3px_0_0_var(--primary)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">{vehicle?.registration}</span>
                      <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
                    </div>
                    <p className="truncate text-sm font-medium">
                      {j.origin.city} → {j.destination.city}
                    </p>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="truncate">{driver?.name} · {j.vehicleType}</span>
                      {driver ? <StatusBadge tone={driver.gps.status === "live" ? GPS_STATUS.demo.tone : GPS_STATUS[driver.gps.status].tone} dot={false} className="h-5 text-[10px]">{driver.gps.status === "live" ? GPS_STATUS.demo.label : GPS_STATUS[driver.gps.status].label}</StatusBadge> : null}
                      <span className="shrink-0 tabular-nums">ETA {formatTime(j.etaAt)}</span>
                    </div>
                    <ProgressBar value={j.progress * 100} barClassName={j.status === "delayed" ? "bg-xd-danger" : undefined} />
                  </button>
                );
              })
            )}
          </div>
          {selected ? (
            <div className="border-t p-3">
              <button
                type="button"
                onClick={() => setSheetJob(selected)}
                className="w-full cursor-pointer rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Open job details
              </button>
            </div>
          ) : null}
        </div>
        <OpsMap
          jobs={visible}
          drivers={showDrivers ? available : []}
          selectedJobId={selected}
          onSelectJob={setSelected}
          className="h-[520px] w-full lg:h-full"
        />
      </div>
      <JobSheet jobId={sheetJob} onClose={() => setSheetJob(null)} />
    </PageContainer>
  );
}

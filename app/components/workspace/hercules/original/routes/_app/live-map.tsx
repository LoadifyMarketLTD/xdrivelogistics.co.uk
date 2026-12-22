"use client";
import { useState, type ReactNode } from "react";
import OpsMap from "../../components/map/ops-map";
import type { MapDriver, MapJob } from "../../components/map/ops-map-types";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Switch } from "../../components/ui/switch";
import { matches } from "../../lib/collections";
import { formatDateTime } from "../../lib/format";
import { GPS_STATUS, type GpsStatus, type Tone } from "../../lib/status";
import { cn } from "../../lib/utils";

type Filter = "all" | "in_transit" | "to_collection" | "delayed";
export type LiveMapJob = {
  id: string;
  reference: string;
  registration: string | null;
  origin: string;
  destination: string;
  driverName: string | null;
  vehicleType: string | null;
  statusLabel: string;
  tone: Tone;
  gps: GpsStatus;
  deliveryAt: string | null;
  moving: boolean;
  collecting: boolean;
  delayed: boolean;
};

const TEST: Record<Filter, (j: LiveMapJob) => boolean> = {
  all: () => true,
  in_transit: (j) => j.moving,
  to_collection: (j) => j.collecting,
  delayed: (j) => j.delayed,
};

export default function LiveMapPage({
  live,
  mapJobs,
  mapDrivers,
  ready,
  loading,
  renderJobSheet,
}: {
  live: LiveMapJob[];
  mapJobs: MapJob[];
  mapDrivers: MapDriver[];
  ready: boolean;
  loading: boolean;
  renderJobSheet: (id: string | null, close: () => void) => ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetJob, setSheetJob] = useState<string | null>(null);
  const [showDrivers, setShowDrivers] = useState(true);

  const count = (f: Filter) => (ready ? live.filter(TEST[f]).length : undefined);
  const visible = live.filter((j) => TEST[filter](j) && matches(search, j.reference, j.registration, j.origin, j.destination, j.driverName));
  const visibleIds = new Set(visible.map((j) => j.id));

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Overview"
        title="Live Operations Map"
        description="Vehicles on live jobs, their routes and status. Only GPS positions recorded by the driver app are plotted. Stale and unavailable positions are flagged."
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
              { value: "all", label: "All", count: count("all") },
              { value: "in_transit", label: "Moving", count: count("in_transit") },
              { value: "to_collection", label: "Collecting", count: count("to_collection") },
              { value: "delayed", label: "Delayed", count: count("delayed") },
            ]}
          />
          <div className="flex flex-wrap gap-x-3 gap-y-1 border-b bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
            <span>GPS key:</span>
            {(["live", "stale", "unavailable"] as const).map((k) => (
              <StatusBadge key={k} tone={GPS_STATUS[k].tone} dot className="h-5 text-[10px]">{GPS_STATUS[k].label}</StatusBadge>
            ))}
          </div>
          <div className="max-h-[260px] flex-1 divide-y overflow-y-auto lg:max-h-[580px]">
            {visible.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {loading ? "Loading live jobs…" : ready ? "No vehicles match this filter." : "Live job data is unavailable."}
              </p>
            ) : (
              visible.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  aria-pressed={selected === j.id}
                  onClick={() => setSelected(j.id)}
                  onDoubleClick={() => setSheetJob(j.id)}
                  className={cn(
                    "w-full cursor-pointer space-y-2 px-4 py-3 text-left transition-colors hover:bg-muted/50",
                    selected === j.id && "bg-accent/60 shadow-[inset_3px_0_0_var(--primary)]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{j.registration ?? j.reference}</span>
                    <StatusBadge tone={j.tone}>{j.statusLabel}</StatusBadge>
                  </div>
                  <p className="truncate text-sm font-medium">
                    {j.origin} → {j.destination}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">{j.driverName ?? "Unassigned"} · {j.vehicleType ?? "Vehicle not set"}</span>
                    <StatusBadge tone={GPS_STATUS[j.gps].tone} dot={false} className="h-5 text-[10px]">{GPS_STATUS[j.gps].label}</StatusBadge>
                    <span className="shrink-0 tabular-nums">Due {j.deliveryAt && Number.isFinite(Date.parse(j.deliveryAt)) ? formatDateTime(j.deliveryAt) : "not set"}</span>
                  </div>
                </button>
              ))
            )}
          </div>
          {selected && visibleIds.has(selected) ? (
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
          jobs={mapJobs.filter((j) => visibleIds.has(j.id))}
          drivers={showDrivers ? mapDrivers : []}
          selectedJobId={selected}
          onSelectJob={setSelected}
          className="h-[520px] w-full lg:h-full"
        />
      </div>
      {renderJobSheet(sheetJob, () => setSheetJob(null))}
    </PageContainer>
  );
}

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Clock, FileWarning, Gauge, Truck, UserX, Users, Wrench } from "lucide-react";
import AlertItem from "@/components/alert-item.tsx";
import JobList from "@/components/job-list.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import OpsMap from "@/components/map/ops-map.tsx";
import Panel from "@/components/panel.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { TERMINAL_JOB_STATUSES } from "@/domain/lifecycle.ts";
import { formatDay, formatNumber, formatPct, formatTime, plural } from "@/lib/format.ts";
import { computeKpis } from "@/lib/kpis.ts";
import { DRIVER_STATUS, VEHICLE_STATUS } from "@/lib/status.ts";

const DAY = 86_400_000;

/** Fleet Manager and Dispatcher share live operations; their focus differs. */
export default function OperationsDashboard({ focus }: { focus: "fleet" | "dispatch" }) {
  const { data, index, anchor } = useOps();
  const [jobId, setJobId] = useState<string | null>(null);
  const k = useMemo(() => computeKpis(data), [data]);
  const todayCollections = data.jobs.filter((j) => Math.abs(Date.parse(j.collectionAt) - anchor) < DAY && !TERMINAL_JOB_STATUSES.includes(j.status));
  const exceptions = data.jobs.filter((j) => ["delayed", "failed_collection", "failed_delivery", "partially_delivered", "pod_pending"].includes(j.status));
  const offRoad = data.vehicles.filter((v) => v.status === "maintenance");
  const serviceSoon = data.vehicles.filter((v) => Date.parse(v.serviceDue) - anchor < 21 * DAY);
  const docs = index.docsExpiring;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {focus === "dispatch" ? (
          <>
            <KpiCard label="Need a driver" value={formatNumber(index.awaitingDriver.length)} icon={UserX} tone="accent" to="/jobs" />
            <KpiCard label="Collections today" value={formatNumber(todayCollections.length)} icon={Clock} tone="info" to="/diary" />
            <KpiCard label="On the road" value={formatNumber(k.live.length)} icon={Truck} to="/live-map" />
            <KpiCard label="Exceptions" value={formatNumber(exceptions.length)} icon={AlertTriangle} tone="danger" to="/tracking" />
            <KpiCard label="Available drivers" value={formatNumber(k.available.length)} icon={Users} tone="success" to="/availability" />
            <KpiCard label="POD outstanding" value={formatNumber(k.podIssues.length)} icon={FileWarning} tone="warning" to="/pod" />
          </>
        ) : (
          <>
            <KpiCard label="Fleet utilisation" value={k.fleetUtilisationPct === null ? null : formatPct(k.fleetUtilisationPct)} icon={Gauge} to="/fleet" />
            <KpiCard label="Vehicles active" value={`${k.activeVehicles.length}/${data.vehicles.length}`} icon={Truck} tone="info" to="/fleet" />
            <KpiCard label="Off road" value={formatNumber(offRoad.length)} icon={Wrench} tone="warning" to="/fleet" />
            <KpiCard label="Service due 21d" value={formatNumber(serviceSoon.length)} icon={Wrench} tone="accent" to="/fleet" />
            <KpiCard label="Documents expiring" value={formatNumber(docs.length)} icon={FileWarning} tone="danger" to="/compliance" />
            <KpiCard label="Available drivers" value={formatNumber(k.available.length)} icon={Users} tone="success" to="/availability" />
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Live operations" description={`${plural(k.live.length, "vehicle")} on live jobs · simulated positions`} bodyClassName="overflow-hidden rounded-b-xl" actions={<Link to="/live-map" className="cursor-pointer text-xs font-medium text-primary hover:underline">Open map</Link>}>
          <OpsMap jobs={k.live} drivers={k.available} onSelectJob={setJobId} showRoutes={false} className="h-[340px] w-full" />
        </Panel>
        {focus === "dispatch" ? (
          <Panel title="Allocation queue" description="Awarded work waiting for a driver" actions={<Link to="/jobs" className="cursor-pointer text-xs font-medium text-primary hover:underline">Jobs</Link>}>
            <JobList jobs={index.awaitingDriver.slice(0, 6)} onOpen={setJobId} empty="Every booking has a driver." />
          </Panel>
        ) : (
          <Panel title="Workshop and roadworthiness" description="Maintenance and MOT/service due">
            {offRoad.length + serviceSoon.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">No vehicles off road or due a service or MOT in the next 21 days.</p>
            ) : null}
            <ul className="divide-y">
              {[...offRoad, ...serviceSoon.filter((v) => !offRoad.includes(v))].slice(0, 7).map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-mono text-xs font-semibold">{v.registration}</span>
                    <span className="truncate text-xs text-muted-foreground">{v.make} · service {formatDay(v.serviceDue)} · MOT {formatDay(v.motDue)}</span>
                  </span>
                  <StatusBadge tone={VEHICLE_STATUS[v.status].tone}>{VEHICLE_STATUS[v.status].label}</StatusBadge>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Exceptions" description="Delays and failed stops" className="xl:col-span-1">
          <JobList jobs={exceptions} onOpen={setJobId} empty="No exceptions right now." trailing={(j) => <span className="text-xs font-semibold text-xd-danger tabular-nums">ETA {formatTime(j.etaAt)}</span>} />
        </Panel>
        <Panel title="Driver board" description="Status and hours today" className="xl:col-span-1">
          <ul className="divide-y">
            {data.drivers.slice(0, 7).map((d) => (
              <li key={d.id} className="space-y-1.5 px-4 py-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{d.name}</span>
                  <StatusBadge tone={DRIVER_STATUS[d.status].tone}>{DRIVER_STATUS[d.status].label}</StatusBadge>
                </div>
                <ProgressBar value={(d.hoursToday / 9) * 100} barClassName={d.hoursToday > 8 ? "bg-xd-warning" : undefined} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Operational alerts" description={`${index.openAlerts.length} open`} actions={<Link to="/alerts" className="cursor-pointer text-xs font-medium text-primary hover:underline">View all</Link>}>
          <div className="divide-y">
            {index.openAlerts.slice(0, 5).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
          </div>
        </Panel>
      </div>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </>
  );
}

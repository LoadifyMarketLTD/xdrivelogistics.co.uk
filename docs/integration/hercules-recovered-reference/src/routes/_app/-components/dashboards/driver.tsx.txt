import { useMemo, useState } from "react";
import { BellRing, CheckCircle2, Clock, MapPin, Truck } from "lucide-react";
import JobList from "@/components/job-list.tsx";
import CollectionPhotos from "@/components/collection-photos.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { formatDateTime, formatNumber } from "@/lib/format.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { JOB_FLOW, TRANSITION_LABEL, EXCEPTION_TARGETS, nextStopStep, TERMINAL_JOB_STATUSES } from "@/domain/lifecycle.ts";
import { GPS_STATUS } from "@/lib/status.ts";

/** Company Driver: big touch targets, current job first, no commercial data. */
export default function DriverDashboard() {
  const { data, index, actor, run } = useOps();
  const [jobId, setJobId] = useState<string | null>(null);
  const me = actor.driverId ? index.driverById.get(actor.driverId) : undefined;
  const sorted = useMemo(() => [...data.jobs].sort((a, b) => a.collectionAt.localeCompare(b.collectionAt)), [data.jobs]);
  const offers = sorted.filter((j) => j.status === "assigned");
  const current = sorted.find((j) => ["to_collection", "at_collection", "collected", "in_transit", "at_delivery", "delayed", "accepted"].includes(j.status));
  const completed = sorted.filter((j) => j.status === "delivered");
  // On the delivery leg the next action is per stop; before that it is the job flow.
  const stopStep = current ? nextStopStep(current) : null;
  const next = current && !stopStep ? JOB_FLOW[current.status].find((s) => !EXCEPTION_TARGETS.includes(s)) : undefined;
  const stop = stopStep?.stop ?? current?.stops.find((s) => s.status === "pending" || s.status === "arrived");
  const podDue = sorted.filter((j) => j.status === "pod_pending");

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="New assignments" value={formatNumber(offers.length)} icon={BellRing} tone="accent" to="/jobs" />
        <KpiCard label="Upcoming" value={formatNumber(sorted.filter((j) => j.status === "accepted").length)} icon={Clock} to="/diary" />
        <KpiCard label="Completed" value={formatNumber(completed.length)} icon={CheckCircle2} tone="success" to="/jobs" />
        <KpiCard label="Hours today" value={me ? `${me.hoursToday.toFixed(1)}h` : null} icon={Truck} tone="info" hint={`${ASSUMPTIONS.dailyDrivingLimitHours.value}h reference (unconfirmed)`} />
      </div>

      <Panel title="Current job" description={current ? `${current.reference} · ${current.vehicleType}` : "Nothing in progress"} bodyClassName="p-4">
        {current ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <MapPin className="mt-1 size-5 shrink-0 text-xd-gold" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Next stop · {stop?.kind === "collection" ? "Collection" : "Delivery"} · {stop ? formatDateTime(stop.at) : ""}</p>
                <p className="text-lg font-semibold">{stop?.place.city}, {stop?.place.region}</p>
                <p className="text-sm text-muted-foreground">{stop?.contactName} · {stop?.contactPhone} · ref {stop?.reference}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {stopStep ? (
                <Button
                  size="lg"
                  variant={stopStep.step === "complete" ? "positive" : "default"}
                  className="h-12 flex-1 text-base"
                  onClick={() =>
                    stopStep.step === "arrive"
                      ? run({ type: "arriveStop", jobId: current.id, stopId: stopStep.stop.id }, `Arrived at ${stopStep.stop.place.city}`)
                      : run({ type: "completeStop", jobId: current.id, stopId: stopStep.stop.id }, `Drop at ${stopStep.stop.place.city} completed. Capture POD next.`)
                  }
                >
                  {stopStep.step === "arrive" ? `Arrived at ${stopStep.stop.place.city}` : `Drop completed at ${stopStep.stop.place.city}`}
                </Button>
              ) : next ? (
                <Button size="lg" className="h-12 flex-1 text-base" onClick={() => run({ type: "setJobStatus", jobId: current.id, status: next }, TRANSITION_LABEL[next])}>
                  {TRANSITION_LABEL[next]}
                </Button>
              ) : null}
              <Button size="lg" variant="secondary" className="h-12" onClick={() => setJobId(current.id)}>Job details and POD</Button>
            </div>
            <CollectionPhotos job={current} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No job in progress. Accept an assignment to start.</p>
        )}
      </Panel>

      {podDue.length ? (
        <Panel title="Proof of delivery outstanding" description="Drops completed without a captured POD. The job is not delivered until each is captured.">
          <JobList jobs={podDue} onOpen={setJobId} empty="" />
        </Panel>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="New assignments" description="Accept or decline. You cannot cancel jobs; contact dispatch instead.">
          <JobList
            jobs={offers}
            onOpen={setJobId}
            empty="No new assignments."
            trailing={(j) => (
              <Button size="sm" variant="positive" onClick={() => run({ type: "respondToJob", jobId: j.id, accept: true }, "Job accepted")}>Accept</Button>
            )}
          />
        </Panel>
        <Panel title="My schedule" description="All assigned work">
          <JobList jobs={sorted.filter((j) => !TERMINAL_JOB_STATUSES.includes(j.status)).slice(0, 6)} onOpen={setJobId} empty="Nothing scheduled." />
        </Panel>
      </div>

      {me ? (
        <Panel title="GPS tracking" bodyClassName="flex flex-wrap items-center gap-3 p-4 text-sm">
          <StatusBadge tone={GPS_STATUS.demo.tone}>{GPS_STATUS.demo.label}</StatusBadge>
          <span className="text-muted-foreground">Last position {me.location.city} at {formatDateTime(me.gps.updatedAt)}. Simulated for this prototype, not a real device.</span>
        </Panel>
      ) : null}
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </>
  );
}

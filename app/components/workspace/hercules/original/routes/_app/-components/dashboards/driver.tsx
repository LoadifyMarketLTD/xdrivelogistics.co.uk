'use client';
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { BellRing, CheckCircle2, Clock, MapPin, Truck } from "lucide-react";
import JobList, { type DashboardJob } from "../../../../components/job-list";
import KpiCard from "../../../../components/kpi-card";
import PageContainer from "../../../../components/page-container";
import PageHeader from "../../../../components/page-header";
import Panel from "../../../../components/panel";
import StatusBadge from "../../../../components/status-badge";
import { Button, buttonVariants } from "../../../../components/ui/button";
import { formatDateTime, formatNumber } from "../../../../lib/format";
import { GPS_STATUS } from "../../../../lib/status";
import { driverJobRow, nextDriverStop } from "../../../../adapters/driver-dashboard";
import { DriverJobSheetPanel } from "../../../../../../DriverJobSheetPanel";
import type { WorkspaceJob } from "../../../../../../useCompanyWorkspaceData";
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from "../../../../../../../../../lib/jobs/workspaceJobStage";
import { tone } from "../../../../../my-loads-detail-adapter";
import "../../../../hercules-source-scoped.css";

type Props = {
  jobs: WorkspaceJob[];
  current: WorkspaceJob | null;
  currentAction: ReactNode;
  readiness: ReactNode;
  alerts?: ReactNode;
  additional?: ReactNode;
  metricUnavailable: boolean;
  refresh: () => void;
  loading: boolean;
  /** Runs the authorised acceptance transition for one new assignment. */
  onAccept?: (job: WorkspaceJob) => void;
  acceptingJobId?: string | null;
};
const CLOSED_STAGES = ["completed", "cancelled", "expired", "disputed"];

/** Company Driver: big touch targets, current job first, no commercial data. */
export default function DriverDashboard({ jobs, current, currentAction, readiness, alerts, additional, metricUnavailable, refresh, loading, onAccept, acceptingJobId }: Props) {
  const [jobId, setJobId] = useState<string | null>(null);
  const sorted = [...jobs].sort((a, b) => String(a.pickup_datetime ?? "").localeCompare(String(b.pickup_datetime ?? "")));
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const offers = sorted.filter((j) => normalizedJobStatus(j) === "allocated");
  const upcoming = sorted.filter((j) => normalizedJobStatus(j) === "accepted");
  const completed = sorted.filter((j) => classifyWorkspaceJobStage(j) === "completed");
  const podDue = completed.filter((j) => j.pod_required === true && j.pod_generated === false);
  const schedule = sorted.filter((j) => !CLOSED_STAGES.includes(classifyWorkspaceJobStage(j)));
  const metric = (value: number) => (metricUnavailable ? null : formatNumber(value));
  const empty = (message: string) => (metricUnavailable ? "Assignment data incomplete or unavailable." : message);
  const list = (rows: WorkspaceJob[]): DashboardJob[] => rows.map((job) => driverJobRow(job));
  const stop = current ? nextDriverStop(current) : null;

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader eyebrow="Company Driver workspace" title="Driver Dashboard" description="Your assigned jobs, next stop and proof of delivery." actions={<Button variant="outline" onClick={refresh} disabled={loading}>Refresh</Button>} />
      {alerts}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="New assignments" value={metric(offers.length)} icon={BellRing} tone="accent" to="/driver/jobs" />
        <KpiCard label="Upcoming" value={metric(upcoming.length)} icon={Clock} to="/driver/history" />
        <KpiCard label="Completed" value={metric(completed.length)} icon={CheckCircle2} tone="success" to="/driver/jobs" />
        <KpiCard label="Hours today" value={null} icon={Truck} tone="info" hint="Driving hours are not recorded" />
      </div>

      <Panel title="Current job" description={current ? `${driverJobRow(current).reference} · ${current.requested_vehicle_label ?? current.vehicle_type?.replace(/_/g, " ") ?? "Vehicle not set"}` : "Nothing in progress"} bodyClassName="p-4">
        {current && stop ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <MapPin className="mt-1 size-5 shrink-0 text-xd-gold" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Next stop · {stop.kind === "collection" ? "Collection" : "Delivery"} · {stop.at ? formatDateTime(stop.at) : "Time not recorded"}</p>
                <p className="text-lg font-semibold">{stop.place}</p>
                <div className="pt-1"><StatusBadge tone={tone(current)}>{workspaceJobOperationalLabel(current)}</StatusBadge></div>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {currentAction}
              <Button size="lg" variant="secondary" className="h-12" onClick={() => setJobId(current.id)}>Job details and POD</Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{empty("No job in progress. Accept an assignment to start.")}</p>
        )}
      </Panel>

      {podDue.length ? (
        <Panel title="Proof of delivery outstanding" description="Completed work without a captured POD.">
          <JobList jobs={list(podDue)} onOpen={setJobId} empty="" />
        </Panel>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="New assignments" description="Accept or decline. You cannot cancel jobs; contact dispatch instead.">
          <JobList
            jobs={list(offers)}
            onOpen={setJobId}
            empty={empty("No new assignments.")}
            trailing={onAccept ? (row) => {
              const job = byId.get(row.id);
              return job ? <Button size="sm" variant="positive" disabled={Boolean(acceptingJobId)} onClick={() => onAccept(job)}>{acceptingJobId === job.id ? "Saving…" : "Accept"}</Button> : null;
            } : undefined}
          />
        </Panel>
        <Panel title="My schedule" description="All assigned work">
          <JobList jobs={list(schedule.slice(0, 6))} onOpen={setJobId} empty={empty("Nothing scheduled.")} />
        </Panel>
      </div>

      <Panel title="GPS tracking" bodyClassName="flex flex-wrap items-center gap-3 p-4 text-sm">
        <StatusBadge tone={GPS_STATUS.unavailable.tone}>Not shown here</StatusBadge>
        <span className="text-muted-foreground">Your position is shared from My Jobs while a job is in progress. It is not shown on this dashboard.</span>
        <Link href="/driver/availability" className={buttonVariants({ variant: "outline", size: "sm" })}>Availability and position</Link>
      </Panel>
      <Panel title="Driver readiness" description="Availability, vehicle and documents" bodyClassName="flex flex-wrap gap-2 p-4">{readiness}</Panel>
      {additional}
      <DriverJobSheetPanel jobId={jobId} onClose={() => setJobId(null)} showPrice={false} />
    </PageContainer>
  );
}

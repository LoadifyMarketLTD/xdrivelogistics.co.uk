'use client';
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, ClipboardList, Gauge, MapPinned, PackageSearch, PoundSterling, Radio, Star, Truck } from "lucide-react";
import JobList from "../../../../components/job-list";
import KpiCard from "../../../../components/kpi-card";
import PageContainer from "../../../../components/page-container";
import PageHeader from "../../../../components/page-header";
import Panel from "../../../../components/panel";
import StatusBadge from "../../../../components/status-badge";
import { Button } from "../../../../components/ui/button";
import { formatDateTime, formatNumber, formatPct } from "../../../../lib/format";
import type { Tone } from "../../../../lib/status";
import { driverJobRow } from "../../../../adapters/driver-dashboard";
import { DriverJobSheetPanel } from "../../../../../../DriverJobSheetPanel";
import type { WorkspaceBid, WorkspaceJob } from "../../../../../../useCompanyWorkspaceData";
import type { NearbyLoads } from "../../../../../../useNearbyLoadMatches";
import { classifyWorkspaceJobStage } from "../../../../../../../../../lib/jobs/workspaceJobStage";
import "../../../../hercules-source-scoped.css";

type CommercialSummary = {
  recordedGrossMargin: number;
  subcontractSpend: number;
  accountsPayable: { received: number; dueForPayment: number; awaitingPayment: number; totalGross: number };
  bookingsSubcontracted: number;
  feedback90Days: { received: number; given: number; receivedRatingAverage: number | null };
};
type Props = {
  jobs: WorkspaceJob[];
  activeJobs: WorkspaceJob[];
  upcomingJobs: WorkspaceJob[];
  latestBookings: WorkspaceJob[];
  bids: WorkspaceBid[];
  jobsKnown: boolean;
  bidsKnown: boolean;
  loading: boolean;
  refresh: () => void;
  summary: CommercialSummary | null;
  summaryLoading: boolean;
  commercialControls: ReactNode;
  alerts: ReactNode;
  availability: string;
  futurePosition: string | null;
  futurePositionDate: string | null;
  vehicle: string;
  memberNames: Record<string, string>;
  nearby?: NearbyLoads;
};

const QUOTE_TONE: Record<string, Tone> = { submitted: "warning", accepted: "success", rejected: "danger", withdrawn: "neutral", expired: "neutral" };
const QUOTE_LABEL: Record<string, string> = { submitted: "Pending", accepted: "Accepted", rejected: "Declined", withdrawn: "Withdrawn", expired: "Expired" };
const money = (amount: number | null | undefined, currency = "GBP") => {
  if (amount == null || !Number.isFinite(amount)) return "Unavailable";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount);
  } catch {
    return "Unavailable";
  }
};
const dateLabel = (value: string | null | undefined) => (value && Number.isFinite(Date.parse(value)) ? formatDateTime(value) : "Not recorded");
const route = (job: WorkspaceJob) => `${job.pickup_location || job.pickup_postcode || "Collection"} → ${job.delivery_location || job.delivery_postcode || "Delivery"}`;
function weekKey(value: Date) {
  const day = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(value)}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
const PanelLink = ({ to, children }: { to: string; children: string }) => (
  <Link href={to} className="cursor-pointer text-xs font-medium text-primary hover:underline">{children}</Link>
);
const Fact = ({ label, value, to }: { label: string; value: ReactNode; to?: string }) => {
  const body = <><span className="text-muted-foreground">{label}</span><span className="font-semibold">{value}</span></>;
  const cls = "flex items-center justify-between gap-3 px-4 py-2.5 text-sm";
  return <li>{to ? <Link href={to} className={`${cls} cursor-pointer hover:bg-muted/40`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
};

/** Owner Driver: the canonical commercial and operational workspace. */
export default function OwnerDriverDashboard(p: Props) {
  const [jobId, setJobId] = useState<string | null>(null);
  const pending = p.bids.filter((q) => q.status === "submitted");
  const decided = p.bids.filter((q) => q.status === "accepted" || q.status === "rejected");
  const won = decided.filter((q) => q.status === "accepted");
  const active = [...p.activeJobs, ...p.upcomingJobs].filter((job, i, all) => all.findIndex((x) => x.id === job.id) === i);
  const jobsById = new Map(p.jobs.map((job) => [job.id, job]));
  const quotes = [...p.bids].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const matches = p.nearby?.loads ?? null;
  const week = weekKey(new Date());
  const collections = active.filter((job) => job.pickup_datetime && Number.isFinite(Date.parse(job.pickup_datetime)) && weekKey(new Date(job.pickup_datetime)) === week).length;
  const podDue = p.jobs.filter((job) => classifyWorkspaceJobStage(job) === "completed" && job.pod_required === true && job.pod_generated === false).length;
  const summary = (value: number | string | null | undefined) => (p.summaryLoading ? "Loading…" : value ?? "Unavailable");
  const rating = p.summary?.feedback90Days.receivedRatingAverage;
  const noJobs = (message: string) => (p.jobsKnown ? message : "Assignment data unavailable or incomplete.");

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader eyebrow="Owner Driver workspace" title="Owner Driver Dashboard" description="Commercial and operational overview of your transport business." actions={<Button variant="outline" onClick={p.refresh} disabled={p.loading}>Refresh</Button>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Matching loads" value={matches ? formatNumber(matches.length) : null} icon={PackageSearch} to="/driver/loads" hint="Fit your vehicle" />
        <KpiCard label="Live quotes" value={p.bidsKnown ? formatNumber(pending.length) : null} icon={ClipboardList} tone="warning" to="/driver/quotes" />
        <KpiCard label="Win rate" value={p.bidsKnown && decided.length ? formatPct((won.length / decided.length) * 100) : null} icon={Star} tone="success" hint={p.bidsKnown ? `${won.length} won of ${decided.length} decided` : undefined} to="/driver/quotes" />
        <KpiCard label="Active jobs" value={p.jobsKnown ? formatNumber(active.length) : null} icon={Truck} to="/driver/jobs" hint={p.jobsKnown ? `${p.activeJobs.length} on the road` : undefined} />
        <KpiCard label="Unpaid invoices" value={null} icon={PoundSterling} tone="danger" to="/driver/finance" hint="Open finance" />
        <KpiCard label="Rating" value={rating != null ? rating.toFixed(1) : null} icon={Star} tone="accent" hint="Last 90 days" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Loads near you" description="Nearest collections for your vehicle" actions={<PanelLink to="/driver/loads">Find loads</PanelLink>}>
          {matches?.length ? (
            <ul className="divide-y">
              {matches.slice(0, 5).map((l) => (
                <li key={l.id}>
                  <Link href={`/driver/loads/${encodeURIComponent(l.id)}`} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <MapPinned className="size-4 shrink-0 text-xd-gold" />
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-normal break-words text-sm font-medium">{l.origin} → {l.destination}</p>
                      <p className="whitespace-normal break-words text-xs text-muted-foreground">
                        {l.emptyMiles != null ? `~${Math.round(l.emptyMiles)} mi empty` : "Distance to collection unavailable"}{l.loadedMiles != null ? ` · ~${Math.round(l.loadedMiles)} mi loaded` : ""} · {dateLabel(l.collectionAt)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">{l.budget != null ? money(l.budget, l.currency) : "Quote"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-6 text-center text-sm text-muted-foreground">{p.nearby?.error || (matches ? "No open loads fit your vehicle right now." : "Loading loads near you…")}</p>
          )}
        </Panel>
        <Panel title="My position" description="Your recorded availability and vehicle" bodyClassName="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{p.futurePosition ? `Planned: ${p.futurePosition}` : "Availability"}</span>
            <StatusBadge tone={p.availability.toLowerCase() === "available" ? "success" : "neutral"}>{p.availability}</StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground">{p.futurePosition ? `Planned for ${dateLabel(p.futurePositionDate)}. ` : ""}Live GPS is not shown on this dashboard.</p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border p-2.5"><p className="text-muted-foreground">Vehicle</p><p className="font-medium">{p.vehicle}</p></div>
            <div className="rounded-lg border p-2.5"><p className="text-muted-foreground">Hours today</p><p className="font-medium">Not recorded</p></div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/driver/availability" className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:underline">
              <Radio className="size-3.5" /> Update availability
            </Link>
            <PanelLink to="/driver/nearby">Who&apos;s nearby</PanelLink>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="My jobs" description="Active and upcoming bookings" actions={<PanelLink to="/driver/jobs">All jobs</PanelLink>}>
          <JobList jobs={active.slice(0, 6).map(driverJobRow)} onOpen={setJobId} empty={noJobs("No active jobs. Win work on the exchange.")} />
        </Panel>
        <Panel title="Submitted quotes" description="Your latest bids" actions={<PanelLink to="/driver/quotes">All quotes</PanelLink>}>
          <ul className="divide-y">
            {quotes.map((q) => {
              const job = jobsById.get(q.job_id);
              return (
                <li key={q.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-normal break-words text-sm font-medium">{job ? route(job) : `Load XDL-${q.job_id.slice(0, 8).toUpperCase()}`}</p>
                    <p className="text-xs text-muted-foreground">{dateLabel(q.created_at)}</p>
                  </div>
                  <span className="text-sm font-semibold">{q.currency ? money(q.amount, q.currency) : money(q.bid_price_gbp)}</span>
                  <StatusBadge tone={QUOTE_TONE[q.status] ?? "neutral"}>{QUOTE_LABEL[q.status] ?? q.status.replace(/_/g, " ")}</StatusBadge>
                </li>
              );
            })}
            {quotes.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{p.bidsKnown ? "No quotes submitted yet." : "Quote dataset unavailable or incomplete."}</li> : null}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Alerts" description="Workspace and data status" actions={<PanelLink to="/driver/action-centre">View all</PanelLink>} className="xl:col-span-2" bodyClassName="space-y-3 p-4">
          {p.alerts}
          <div className="flex flex-wrap gap-3">
            <PanelLink to="/driver/notifications">Notifications</PanelLink>
            <PanelLink to="/driver/load-alerts">Load alerts</PanelLink>
            <PanelLink to="/driver/documents">Documents</PanelLink>
          </div>
        </Panel>
        <Panel title="This week" bodyClassName="grid grid-cols-2 gap-px bg-border">
          {[
            { label: "Collections booked", value: p.jobsKnown ? collections : null, icon: CalendarCheck },
            { label: "Delivered (14d)", value: null, icon: Truck },
            { label: "POD to complete", value: p.jobsKnown ? podDue : null, icon: ClipboardList },
            { label: "Utilisation", value: null, icon: Gauge },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-1.5 bg-card p-4">
              <s.icon className="size-4 text-muted-foreground" />
              <span className={s.value === null ? "text-sm font-medium text-muted-foreground" : "text-xl font-semibold tracking-tight"}>{s.value ?? "Unavailable"}</span>
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
          ))}
        </Panel>
      </div>

      {/* XDrive functions the original demo did not have, on the original panel. */}
      <Panel title="Reports & statistics" description="Verified figures for the selected period" actions={p.commercialControls}>
        <div className="grid xl:grid-cols-2">
          <ul className="divide-y">
            <Fact label="Gross margin" value={summary(p.summary ? money(p.summary.recordedGrossMargin) : null)} to="/driver/finance" />
            <Fact label="Sub-contract spend" value={summary(p.summary ? money(p.summary.subcontractSpend) : null)} to="/driver/finance" />
            <Fact label="Bookings sub-contracted" value={summary(p.summary?.bookingsSubcontracted)} to="/driver/finance" />
            <Fact label="Assigned work" value={p.jobsKnown ? p.jobs.length : "Unavailable"} to="/driver/history" />
            <Fact label="Return journeys" value="View register" to="/driver/returns" />
          </ul>
          <ul className="divide-y border-t">
            <Fact label="Feedback received (90 days)" value={summary(p.summary?.feedback90Days.received)} />
            <Fact label="Feedback given (90 days)" value={summary(p.summary?.feedback90Days.given)} />
            <Fact label="All reports" value="Open" to="/driver/reports" />
          </ul>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Accounts payable" description="Invoices received in the selected period" actions={<PanelLink to="/driver/finance?view=payables">Open ledger</PanelLink>}>
          <ul className="divide-y">
            <Fact label="Latest invoices received" value={summary(p.summary?.accountsPayable.received)} />
            <Fact label="Due for payment" value={summary(p.summary?.accountsPayable.dueForPayment)} />
            <Fact label="Awaiting payment" value={summary(p.summary?.accountsPayable.awaitingPayment)} />
            <Fact label="Selected period total" value={summary(p.summary ? money(p.summary.accountsPayable.totalGross) : null)} />
          </ul>
        </Panel>
        <Panel title="Latest bookings" description="Latest booked work and proof of delivery" actions={<PanelLink to="/driver/history">View all</PanelLink>}>
          {p.latestBookings.length ? (
            <ul className="divide-y">
              {p.latestBookings.map((job) => (
                <li key={job.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-normal break-words text-sm font-medium">{route(job)}</p>
                    <p className="whitespace-normal break-words text-xs text-muted-foreground">{dateLabel(job.pickup_datetime)} · {p.memberNames[job.id] ?? job.client_name ?? "Member not supplied"}</p>
                  </div>
                  <StatusBadge tone={driverJobRow(job).tone}>{driverJobRow(job).statusLabel}</StatusBadge>
                  <PanelLink to={`/driver/jobs/${encodeURIComponent(job.id)}`}>{classifyWorkspaceJobStage(job) === "completed" ? "POD" : "Open job"}</PanelLink>
                </li>
              ))}
            </ul>
          ) : <p className="p-6 text-center text-sm text-muted-foreground">{noJobs("No bookings yet.")}</p>}
        </Panel>
      </div>
      <DriverJobSheetPanel jobId={jobId} onClose={() => setJobId(null)} showPrice />
    </PageContainer>
  );
}

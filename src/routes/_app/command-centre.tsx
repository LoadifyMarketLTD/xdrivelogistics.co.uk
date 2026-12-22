import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Gauge,
  Handshake,
  PoundSterling,
  Truck,
  Users,
} from "lucide-react";
import AlertItem from "@/components/alert-item.tsx";
import RevenueChart from "@/components/charts/revenue-chart.tsx";
import DataTable, { type Column } from "@/components/data-table.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import OpsMap from "@/components/map/ops-map.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import RouteCell from "@/components/route-cell.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { pctChange } from "@/lib/collections.ts";
import { formatCompactMoney, formatMoney, formatNumber, formatPct, formatTime, plural } from "@/lib/format.ts";
import { computeKpis } from "@/lib/kpis.ts";
import { useTenantAnalytics } from "@/hooks/use-tenant-analytics.ts";
import { JOB_STATUS } from "@/lib/status.ts";
import type { Job } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/command-centre")({
  head: () => ({ meta: [{ title: "Command centre | XDrive Operations" }] }),
  component: CommandCentrePage,
});

function CommandCentrePage() {
  const { data, index, actor } = useOps();
  const scope = actor.role === "super_admin" ? "Platform-wide across every booking" : `${actor.party}'s own bookings`;
  const [jobId, setJobId] = useState<string | null>(null);
  const k = useMemo(() => computeKpis(data), [data]);
  const a = useTenantAnalytics(12);
  const [prevWeek, thisWeek] = a.weeks.slice(-2);

  const columns: Column<Job>[] = [
    { key: "ref", header: "Job", cell: (j) => <span className="font-mono text-xs font-medium">{j.reference}</span> },
    { key: "route", header: "Route", cell: (j) => <RouteCell origin={j.origin} destination={j.destination} /> },
    { key: "driver", header: "Driver", cell: (j) => (j.driverId ? index.driverById.get(j.driverId)?.name : undefined) ?? "Unassigned", className: "max-lg:hidden" },
    {
      key: "progress",
      header: "Progress",
      className: "w-40 max-md:hidden",
      cell: (j) => <ProgressBar value={j.progress * 100} barClassName={j.status === "delayed" ? "bg-xd-danger" : undefined} />,
    },
    { key: "eta", header: "ETA", cell: (j) => <span className="tabular-nums">{formatTime(j.etaAt)}</span>, sortValue: (j) => j.etaAt },
    { key: "status", header: "Status", cell: (j) => <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge> },
  ];

  const pipeline = [
    { label: "Open loads", value: data.loads.filter((l) => l.status === "open").length, to: "/marketplace" as const },
    { label: "Quoted", value: data.loads.filter((l) => l.status === "quoted").length, to: "/loads" as const },
    { label: "Awaiting driver", value: index.awaitingDriver.length, to: "/jobs" as const },
    { label: "Live", value: k.live.length, to: "/tracking" as const },
    { label: "Delivered (14d)", value: k.delivered.length, to: "/pod" as const },
    { label: "Invoiced", value: data.invoices.filter((i) => i.status !== "ready").length, to: "/finance" as const },
  ];
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.value));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Executive overview"
        title="Operations Command Centre"
        description={`${scope}: marketplace activity, live jobs, fleet, finance and risk. Demonstration data until the read-only XDrive connection is configured.`}
        actions={
          <Button render={<Link to="/live-map" />} nativeButton={false}>
            Open live map <ArrowRight className="size-4" />
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Live jobs" value={formatNumber(k.live.length)} icon={Truck} hint={`${k.delayed.length} delayed`} />
        <KpiCard label="On-time drops" value={thisWeek.onTimePct === null ? null : formatPct(thisWeek.onTimePct)} icon={Clock} tone="success" hint="This week, your scope" />
        <KpiCard label={`Week ${a.valueLabel.toLowerCase()}`} value={thisWeek.valuePence === null ? null : formatCompactMoney(thisWeek.valuePence)} icon={PoundSterling} tone="info" delta={pctChange(thisWeek.valuePence ?? 0, prevWeek.valuePence ?? 0)} hint="Completed jobs, net of VAT" />
        <KpiCard label="Open loads" value={formatNumber(k.openLoads.length)} icon={Handshake} tone="primary" hint={`${plural(k.pendingQuotes.length, "quote")} pending`} />
        <KpiCard label="Fleet utilisation" value={k.fleetUtilisationPct === null ? null : formatPct(k.fleetUtilisationPct)} icon={Gauge} tone="warning" hint={`${plural(k.available.length, "driver")} available`} />
        <KpiCard label="Overdue" value={formatCompactMoney(k.overduePence)} icon={AlertTriangle} tone="danger" hint={`${plural(k.overdue.length, "invoice")}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={actor.role === "super_admin" ? "Network right now" : "Your fleet right now"}
          description={`${plural(k.live.length, "vehicle")} on live jobs · ${plural(k.available.length, "driver")} available`}
          actions={<Legend />}
          bodyClassName="overflow-hidden rounded-b-xl"
        >
          <OpsMap jobs={k.live} drivers={k.available} onSelectJob={setJobId} showRoutes={false} className="h-[380px] w-full" />
        </Panel>
        <Panel
          title="Priority alerts"
          description={`${index.openAlerts.length} open`}
          actions={
            <Link to="/alerts" className="cursor-pointer text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          }
        >
          <div className="divide-y">
            {index.openAlerts.slice(0, 6).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Booked value trend" description="Completed jobs by collection week, last 12 weeks" className="xl:col-span-2" bodyClassName="p-4">
          <RevenueChart weeks={a.weeks} label={a.valueLabel} className="h-[240px] w-full" />
        </Panel>
        <Panel title="Job pipeline" description="From posted load to invoice" bodyClassName="space-y-3 p-4">
          {pipeline.map((p) => (
            <Link key={p.label} to={p.to} className="group block cursor-pointer space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground group-hover:text-foreground">{p.label}</span>
                <span className="font-semibold tabular-nums">{p.value}</span>
              </div>
              <ProgressBar value={(p.value / maxPipe) * 100} className="h-2" />
            </Link>
          ))}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Live jobs"
          description="Click a job for timeline, driver and actions"
          actions={
            <Link to="/jobs" className="cursor-pointer text-xs font-medium text-primary hover:underline">
              All jobs
            </Link>
          }
        >
          <DataTable
            rows={k.live}
            columns={columns}
            rowKey={(j) => j.id}
            onRowClick={(j) => setJobId(j.id)}
            pageSize={7}
            dense
            initialSort={{ key: "eta", dir: "asc" }}
          />
        </Panel>
        <Panel title="Today at a glance" bodyClassName="grid grid-cols-2 gap-px bg-border">
          {[
            { label: "Collections due", value: data.jobs.filter((j) => j.status === "to_collection" || j.status === "at_collection").length, icon: Truck },
            { label: "Drivers on duty", value: data.drivers.filter((d) => d.status !== "off_duty").length, icon: Users },
            { label: "POD exceptions", value: k.podIssues.length, icon: AlertTriangle },
            { label: "Receivables", value: formatMoney(k.receivablePence), icon: PoundSterling },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-2 bg-card p-4">
              <s.icon className="size-4 text-muted-foreground" />
              <span className="text-xl font-semibold tracking-tight">{s.value}</span>
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
          ))}
        </Panel>
      </div>

      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}

function Legend() {
  const items = [
    { label: "In transit", className: "bg-xd-royal" },
    { label: "Delayed", className: "bg-xd-danger" },
    { label: "Available driver", className: "border-2 border-xd-light-green bg-white" },
  ];
  return (
    <div className="hidden flex-wrap gap-3 sm:flex">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={`size-2.5 rounded-full ${i.className}`} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

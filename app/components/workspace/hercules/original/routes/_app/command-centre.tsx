"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock, Gauge, Handshake, PoundSterling, Truck, Users } from "lucide-react";
import AlertItem from "../../components/alert-item";
import RevenueChart from "../../components/charts/revenue-chart";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import OpsMap from "../../components/map/ops-map";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import ProgressBar from "../../components/progress-bar";
import StatusBadge from "../../components/status-badge";
import { buttonVariants } from "../../components/ui/button";
import type { CommandCentreModel } from "../../adapters/command-centre-ops";
import { formatDateTime, formatNumber } from "../../lib/format";
import type { LiveMapJob } from "./live-map";

const COLUMNS: Column<LiveMapJob>[] = [
  { key: "ref", header: "Job", cell: (j) => <span className="font-mono text-xs font-medium">{j.reference}</span> },
  { key: "route", header: "Route", cell: (j) => <span className="font-medium">{j.origin} <span className="text-muted-foreground">→</span> {j.destination}</span> },
  { key: "driver", header: "Driver", cell: (j) => j.driverName ?? "Unassigned", className: "max-lg:hidden" },
  { key: "due", header: "Delivery due", cell: (j) => <span className="tabular-nums">{j.deliveryAt && Number.isFinite(Date.parse(j.deliveryAt)) ? formatDateTime(j.deliveryAt) : "Not set"}</span>, sortValue: (j) => j.deliveryAt },
  { key: "status", header: "Status", cell: (j) => <StatusBadge tone={j.tone}>{j.statusLabel}</StatusBadge> },
];

export default function CommandCentrePage({ model, renderJobSheet }: { model: CommandCentreModel; renderJobSheet: (id: string | null, close: () => void) => ReactNode }) {
  const [jobId, setJobId] = useState<string | null>(null);
  const { kpis: k, map, pipeline, today } = model;
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.value ?? 0));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Executive overview"
        title="Operations Command Centre"
        description="Your company's own bookings: marketplace activity, live jobs, fleet, finance and risk."
        actions={
          <Link href="/admin/fleet/positions" className={buttonVariants()}>
            Open live map <ArrowRight className="size-4" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Live jobs" value={k.live} icon={Truck} hint={k.liveHint} />
        <KpiCard label="On-time drops" value={null} icon={Clock} tone="success" hint="No verified drop times" />
        <KpiCard label="Week revenue earned" value={k.week} icon={PoundSterling} tone="info" delta={k.weekDelta} hint="Completed jobs, net of VAT" />
        <KpiCard label="Open loads" value={k.openLoads} icon={Handshake} tone="primary" hint={k.openLoadsHint} />
        <KpiCard label="Fleet utilisation" value={k.utilisation} icon={Gauge} tone="warning" hint={k.utilisationHint} />
        <KpiCard label="Overdue" value={k.overdue} icon={AlertTriangle} tone="danger" hint={k.overdueHint} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Your fleet right now"
          description={model.mapDescription}
          actions={<Legend />}
          bodyClassName="overflow-hidden rounded-b-xl"
        >
          <OpsMap jobs={map.mapJobs} drivers={map.mapDrivers} onSelectJob={setJobId} className="h-[380px] w-full" />
        </Panel>
        <Panel
          title="Priority alerts"
          description={model.alertsDescription}
          actions={
            <Link href="/admin/action-centre" className="cursor-pointer text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          }
        >
          <div className="divide-y">
            {model.alerts.slice(0, 6).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
          </div>
          {model.alerts.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{model.alertsComplete ? "No open alerts." : "Alert data is unavailable."}</p>
          ) : null}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Booked value trend" description="Completed jobs by collection week, last 12 weeks" className="xl:col-span-2" bodyClassName="p-4">
          {model.weeks ? <RevenueChart weeks={model.weeks} label="Revenue earned" className="h-[240px] w-full" /> : <p className="p-6 text-center text-sm text-muted-foreground">{model.trendMessage}</p>}
        </Panel>
        <Panel title="Job pipeline" description="From posted load to invoice" bodyClassName="space-y-3 p-4">
          {pipeline.map((p) => (
            <Link key={p.label} href={p.to} className="group block cursor-pointer space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground group-hover:text-foreground">{p.label}</span>
                <span className="font-semibold tabular-nums">{p.value === null ? "Unavailable" : formatNumber(p.value)}</span>
              </div>
              {p.value === null ? null : <ProgressBar value={(p.value / maxPipe) * 100} className="h-2" />}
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
            <Link href="/admin/jobs" className="cursor-pointer text-xs font-medium text-primary hover:underline">
              All jobs
            </Link>
          }
        >
          <DataTable
            rows={map.live}
            columns={COLUMNS}
            rowKey={(j) => j.id}
            onRowClick={(j) => setJobId(j.id)}
            pageSize={7}
            dense
            initialSort={{ key: "due", dir: "asc" }}
            emptyTitle={model.jobsReady ? "No live jobs" : "Live jobs unavailable"}
            emptyDescription={model.jobsReady ? "Jobs appear here once a driver is on the way." : "The job register could not be read completely."}
          />
        </Panel>
        <Panel title="Today at a glance" bodyClassName="grid grid-cols-2 gap-px bg-border">
          {[
            { label: "Collections due", value: today.collections, icon: Truck },
            // Driver shifts are not recorded in XDrive.
            { label: "Drivers on duty", value: null, icon: Users },
            { label: "POD exceptions", value: today.podExceptions, icon: AlertTriangle },
            { label: "Receivables", value: today.receivables, icon: PoundSterling },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-2 bg-card p-4">
              <s.icon className="size-4 text-muted-foreground" />
              {s.value === null ? <span className="text-sm font-medium text-muted-foreground">Unavailable</span> : <span className="text-xl font-semibold tracking-tight">{s.value}</span>}
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
          ))}
        </Panel>
      </div>

      {renderJobSheet(jobId, () => setJobId(null))}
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

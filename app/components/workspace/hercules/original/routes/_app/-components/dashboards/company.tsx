'use client';
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ClipboardList, FileWarning, Handshake, PoundSterling, Truck, UserX } from "lucide-react";
import AlertItem from "../../../../components/alert-item";
import RevenueChart from "../../../../components/charts/revenue-chart";
import JobList from "../../../../components/job-list";
import KpiCard from "../../../../components/kpi-card";
import Panel from "../../../../components/panel";
import type { CompanyDashboardModel } from "../../../../adapters/company-dashboard";
import ProgressBar from "../../../../components/progress-bar";

/** Company Admin: commercial pipeline, operations and finance in one view. */
export default function CompanyDashboard({model,renderJobSheet}:{model:CompanyDashboardModel;renderJobSheet:(id:string|null,close:()=>void)=>ReactNode}) {
  const [jobId, setJobId] = useState<string | null>(null);
  const { pipeline, k, a, alerts } = model;
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.value ?? 0));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Quote win rate" value={k.quoteWinRate} icon={Handshake} tone="success" to="/admin/quotes" hint={k.quoteHint} />
        <KpiCard label="Active jobs" value={k.activeCount} icon={Truck} to="/admin/jobs" hint={k.delayHint} />
        <KpiCard label="Need a driver" value={k.needDriver} icon={UserX} tone="accent" hint={k.needDriverHint} to="/admin/fleet/assignments" />
        <KpiCard label="Receivables" value={k.receivables} icon={PoundSterling} tone="info" to="/admin/invoices" />
        <KpiCard label="Overdue" value={k.overdue} icon={ClipboardList} tone="danger" to="/admin/invoices" hint={k.overdueHint} />
        <KpiCard label="Compliance actions" value={k.compliance} icon={FileWarning} tone="warning" hint={k.complianceHint} to="/admin/documents?type=vehicle" />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Revenue trend" description="Your completed jobs by collection week, net of VAT" className="xl:col-span-2" bodyClassName="p-4">
          {a.weeks ? <><RevenueChart weeks={a.weeks} label={a.valueLabel} className="h-[230px] w-full" /><details className="mt-2 text-xs"><summary>Weekly revenue values</summary><ul>{a.weeks.map(w=><li key={w.week}>{w.week}: {new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(w.valuePence/100)} ({w.jobs} jobs)</li>)}</ul></details></> : <p className="flex h-[230px] items-center justify-center text-sm text-muted-foreground" role="status">{a.unavailable}</p>}
        </Panel>
        <Panel title="Work pipeline" description="From quote to cash" bodyClassName="space-y-3 p-4">
          {pipeline.map((p) => (
            <Link key={p.label} href={p.to} className="group block cursor-pointer space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground group-hover:text-foreground">{p.label}</span>
                <span className="font-semibold tabular-nums">{p.value ?? "Unavailable"}</span>
              </div>
              {p.value !== null && <ProgressBar value={(p.value / maxPipe) * 100} className="h-2" />}
            </Link>
          ))}
        </Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Active jobs" actions={<Link href="/admin/jobs" className="cursor-pointer text-xs font-medium text-primary hover:underline">All jobs</Link>}>
          {k.jobsReady ? <JobList jobs={k.active.slice(0, 6)} onOpen={setJobId} empty="No active jobs." /> : <p className="p-6 text-center text-sm" role="status">{k.jobsUnavailable}</p>}
        </Panel>
        <Panel title="Alerts" description={alerts.description} actions={<Link href="/admin/action-centre" className="cursor-pointer text-xs font-medium text-primary hover:underline">View all</Link>}>
          <div className="divide-y">
            {alerts.rows.slice(0, 6).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
            {!alerts.rows.length && alerts.complete && <p className="p-6 text-center text-sm text-muted-foreground">No recorded alerts.</p>}
            {!alerts.complete && <p className="p-3 text-sm text-muted-foreground" role="status">Some alert records are unavailable.</p>}
          </div>
        </Panel>
      </div>
      {renderJobSheet(jobId, () => setJobId(null))}
    </>
  );
}

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ClipboardList, FileWarning, Handshake, PoundSterling, Truck, UserX } from "lucide-react";
import AlertItem from "@/components/alert-item.tsx";
import RevenueChart from "@/components/charts/revenue-chart.tsx";
import JobList from "@/components/job-list.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import Panel from "@/components/panel.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { sum } from "@/lib/collections.ts";
import { formatCompactMoney, formatNumber, formatPct, plural } from "@/lib/format.ts";
import { computeKpis } from "@/lib/kpis.ts";
import { useTenantAnalytics } from "@/hooks/use-tenant-analytics.ts";

/** Company Admin: commercial pipeline, operations and finance in one view. */
export default function CompanyDashboard() {
  const { data, index, actor } = useOps();
  const [jobId, setJobId] = useState<string | null>(null);
  const k = useMemo(() => computeKpis(data), [data]);
  const a = useTenantAnalytics(12);
  const myQuotes = data.quotes.filter((q) => q.carrier === actor.party);
  const won = myQuotes.filter((q) => q.status === "accepted").length;
  const decided = myQuotes.filter((q) => q.status === "accepted" || q.status === "declined").length;
  const sales = data.invoices.filter((i) => i.issuer === actor.party);
  const receivable = sales.filter((i) => ["sent", "overdue", "processing"].includes(i.status));

  const pipeline = [
    { label: "Live quotes", value: myQuotes.filter((q) => q.status === "pending").length, to: "/quotes" as const },
    { label: "Awaiting driver", value: index.awaitingDriver.length, to: "/jobs" as const },
    { label: "Driver confirmed", value: data.jobs.filter((j) => j.status === "accepted" || j.status === "assigned").length, to: "/diary" as const },
    { label: "On the road", value: k.live.length, to: "/tracking" as const },
    { label: "POD outstanding", value: k.podIssues.length, to: "/pod" as const },
    { label: "Unpaid invoices", value: receivable.length, to: "/finance" as const },
  ];
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.value));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Quote win rate" value={decided ? formatPct((won / decided) * 100) : null} icon={Handshake} tone="success" to="/quotes" hint={`${won} won`} />
        <KpiCard label="Active jobs" value={formatNumber(k.active.length)} icon={Truck} to="/jobs" hint={`${k.delayed.length} delayed`} />
        <KpiCard label="Need a driver" value={formatNumber(index.awaitingDriver.length)} icon={UserX} tone="accent" to="/jobs" />
        <KpiCard label="Receivables" value={formatCompactMoney(sum(receivable, (i) => i.netPence + i.vatPence))} icon={PoundSterling} tone="info" to="/finance" />
        <KpiCard label="Overdue" value={formatCompactMoney(k.overduePence)} icon={ClipboardList} tone="danger" to="/finance" hint={`${plural(k.overdue.length, "invoice")}`} />
        <KpiCard label="Compliance actions" value={formatNumber(index.docsExpiring.length)} icon={FileWarning} tone="warning" to="/compliance" />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Revenue trend" description="Your completed jobs by collection week, net of VAT" className="xl:col-span-2" bodyClassName="p-4">
          <RevenueChart weeks={a.weeks} label={a.valueLabel} className="h-[230px] w-full" />
        </Panel>
        <Panel title="Work pipeline" description="From quote to cash" bodyClassName="space-y-3 p-4">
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
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Active jobs" actions={<Link to="/jobs" className="cursor-pointer text-xs font-medium text-primary hover:underline">All jobs</Link>}>
          <JobList jobs={k.active.slice(0, 6)} onOpen={setJobId} empty="No active jobs." />
        </Panel>
        <Panel title="Alerts" description={`${index.openAlerts.length} open`} actions={<Link to="/alerts" className="cursor-pointer text-xs font-medium text-primary hover:underline">View all</Link>}>
          <div className="divide-y">
            {index.openAlerts.slice(0, 6).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
          </div>
        </Panel>
      </div>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </>
  );
}

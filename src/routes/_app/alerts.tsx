import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, BellOff, CheckCheck, Info, OctagonAlert } from "lucide-react";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatDateTime } from "@/lib/format.ts";
import { ALERT_SEVERITY } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { AlertCategory, AlertSeverity } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/alerts")({
  head: () => ({ meta: [{ title: "Alerts | XDrive Operations" }] }),
  component: AlertsPage,
});

type Filter = "open" | "all" | AlertSeverity;
const CATEGORIES: Array<AlertCategory | "All"> = ["All", "Delay", "Compliance", "Finance", "POD", "Marketplace", "Fleet"];
const ICON: Record<AlertSeverity, typeof Info> = { critical: OctagonAlert, warning: AlertTriangle, info: Info };
const ICON_BG: Record<AlertSeverity, string> = {
  critical: "bg-xd-danger/10 text-xd-danger",
  warning: "bg-xd-warning/10 text-[#8A5A00]",
  info: "bg-xd-teal/10 text-[#0B746B]",
};

function AlertsPage() {
  const { data, index, run, can } = useOps();
  const [filter, setFilter] = useState<Filter>("open");
  const [category, setCategory] = useState<AlertCategory | "All">("All");
  const [search, setSearch] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const open = index.openAlerts;
  const rows = data.alerts.filter(
    (a) =>
      (filter === "all" || (filter === "open" ? !a.acknowledged : a.severity === filter && !a.acknowledged)) &&
      (category === "All" || a.category === category) &&
      matches(search, a.title, a.detail),
  );
  const sev = (s: AlertSeverity) => open.filter((a) => a.severity === s).length;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Overview"
        title="Operational Alerts"
        description="Delays, compliance expiries, disputed PODs, overdue invoices and urgent marketplace work, prioritised."
        actions={
          <Button variant="secondary" disabled={open.length === 0 || !can("alerts.ack")} onClick={() => run({ type: "acknowledgeAll" }, "All alerts acknowledged")}>
            <CheckCheck className="size-4" /> Acknowledge all
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Open alerts" value={String(open.length)} icon={AlertTriangle} />
        <KpiCard label="Critical" value={String(sev("critical"))} icon={OctagonAlert} tone="danger" />
        <KpiCard label="Warnings" value={String(sev("warning"))} icon={AlertTriangle} tone="warning" />
        <KpiCard label="Info" value={String(sev("info"))} icon={Info} tone="info" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search alerts…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "open", label: "Open", count: open.length },
            { value: "critical", label: "Critical", count: sev("critical") },
            { value: "warning", label: "Warning", count: sev("warning") },
            { value: "info", label: "Info", count: sev("info") },
            { value: "all", label: "All incl. acknowledged", count: data.alerts.length },
          ]}
        />
        <div className="flex gap-1.5 overflow-x-auto border-b px-4 py-2.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={cn(
                "h-7 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-medium",
                category === c ? "border-primary bg-accent text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <Empty className="py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon"><BellOff /></EmptyMedia>
              <EmptyTitle>All clear</EmptyTitle>
              <EmptyDescription>No alerts match this view.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y">
            {rows.map((a) => {
              const Icon = ICON[a.severity];
              const job = a.jobId ? index.jobById.get(a.jobId) : undefined;
              return (
                <li key={a.id} className={cn("flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center", a.acknowledged && "opacity-55")}>
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", ICON_BG[a.severity])}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{a.title}</p>
                      <StatusBadge tone={ALERT_SEVERITY[a.severity].tone}>{ALERT_SEVERITY[a.severity].label}</StatusBadge>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{a.category}</span>
                    </div>
                    <p className="pt-0.5 text-sm text-muted-foreground">{a.detail}</p>
                    <p className="pt-1 text-xs text-muted-foreground">{formatDateTime(a.at)}{job ? ` · ${job.reference}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {job ? (
                      <Button size="sm" variant="ghost" onClick={() => setJobId(job.id)}>View job</Button>
                    ) : null}
                    {!a.acknowledged && can("alerts.ack") ? (
                      <Button size="sm" variant="secondary" onClick={() => run({ type: "acknowledgeAlert", id: a.id })}>
                        Acknowledge
                      </Button>
                    ) : (
                      <span className="self-center text-xs text-muted-foreground">{a.acknowledged ? "Acknowledged" : "Open"}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}

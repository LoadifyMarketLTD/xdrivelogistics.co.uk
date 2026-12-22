import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, FileDown, FileSignature, MapPinCheck, PenLine, ShieldAlert, TimerReset } from "lucide-react";
import DataTable, { type Column } from "@/components/data-table.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import PodCaptureDialog from "@/components/pod-capture-dialog.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches } from "@/lib/collections.ts";
import { downloadPod } from "@/lib/download.ts";
import ExportMenu from "@/components/export-menu.tsx";
import { formatDateTime, formatNumber, formatPct } from "@/lib/format.ts";
import { POD_STATUS } from "@/lib/status.ts";
import { evidenceSummary } from "@/domain/pod-evidence.ts";
import type { PodException, PodStatus, ProofOfDelivery } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/pod")({
  head: () => ({ meta: [{ title: "Proof of delivery | XDrive Operations" }] }),
  component: PodPage,
});

type Filter = "all" | PodStatus | "exceptions";
const EXCEPTION_LABEL: Record<PodException, string> = { none: "", partial: "Partial", damaged: "Damaged" };

function PodPage() {
  const { data, index, can, run } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [capture, setCapture] = useState<ProofOfDelivery | null>(null);
  const counts = countBy(data.pods, (p) => p.status);
  const exceptions = data.pods.filter((p) => p.exception !== "none");
  const rows = data.pods.filter((p) => {
    const job = index.jobById.get(p.jobId);
    const ok = filter === "all" || (filter === "exceptions" ? p.exception !== "none" : p.status === filter);
    return ok && matches(search, job?.reference, job?.customer, p.recipientName, p.location.city);
  });
  const captured = counts.captured ?? 0;
  const located = data.pods.filter((p) => p.geo.status === "captured").length;
  const recorded = data.pods.filter((p) => p.source === "recorded" && p.status !== "awaiting").length;

  const columns: Column<ProofOfDelivery>[] = [
    { key: "job", header: "Job", cell: (p) => <span className="font-mono text-xs font-medium">{index.jobById.get(p.jobId)?.reference}</span>, sortValue: (p) => index.jobById.get(p.jobId)?.reference ?? "" },
    {
      key: "stop",
      header: "Stop",
      cell: (p) => {
        const j = index.jobById.get(p.jobId);
        const n = j ? j.stops.findIndex((s) => s.id === p.stopId) : -1;
        return (
          <div className="flex flex-col">
            <span className="font-medium">{p.location.city}</span>
            <span className="text-xs text-muted-foreground">Drop {n} of {(j?.stops.length ?? 1) - 1}</span>
          </div>
        );
      },
    },
    { key: "customer", header: "Customer", cell: (p) => index.jobById.get(p.jobId)?.customer, className: "max-lg:hidden" },
    { key: "signed", header: "Recipient", cell: (p) => p.recipientName ?? <span className="text-muted-foreground">Pending</span> },
    {
      key: "evidence",
      header: "Evidence",
      className: "max-md:hidden",
      cell: (p) => (
        <div className="flex flex-col gap-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1"><Camera className="size-3.5" />{p.photos.length}</span>
            <span className={p.signature ? "flex items-center gap-1 text-foreground" : "flex items-center gap-1"}><PenLine className="size-3.5" />{p.signature ? "Signed" : "No sig."}</span>
            <span className={p.geo.status === "captured" ? "flex items-center gap-1 text-foreground" : "flex items-center gap-1"}><MapPinCheck className="size-3.5" />{p.geo.status === "captured" ? `±${p.geo.fix.accuracyM} m` : "No fix"}</span>
          </div>
          {p.status !== "awaiting" ? (
            <span className={p.source === "recorded" ? "text-[11px] text-xd-royal" : "text-[11px] text-[#8A5A00]"}>{p.source === "recorded" ? "Captured this session · not stored" : "Generated demo record"}</span>
          ) : null}
        </div>
      ),
    },
    { key: "at", header: "Captured", cell: (p) => (p.capturedAt ? formatDateTime(p.capturedAt) : "-"), sortValue: (p) => p.capturedAt ?? "", className: "max-xl:hidden" },
    {
      key: "status",
      header: "Status",
      cell: (p) => (
        <div className="flex flex-col items-start gap-1">
          <div className="flex gap-1">
            <StatusBadge tone={POD_STATUS[p.status].tone}>{POD_STATUS[p.status].label}</StatusBadge>
            {p.exception !== "none" ? <StatusBadge tone="danger" dot={false}>{EXCEPTION_LABEL[p.exception]}</StatusBadge> : null}
          </div>
          {p.status === "disputed" ? <span className="max-w-48 truncate text-[11px] text-xd-danger">{p.note}</span> : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (p) => {
        const job = index.jobById.get(p.jobId);
        return (
          <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            {p.status === "awaiting" && can("pod.capture") ? <Button size="sm" onClick={() => setCapture(p)}>Capture</Button> : null}
            {p.status === "disputed" && can("pod.resolve") ? <Button size="sm" variant="secondary" onClick={() => run({ type: "resolvePod", id: p.id }, "Exception resolved. Invoicing unlocked.")}>Resolve</Button> : null}
            {p.status !== "awaiting" && job ? (
              <Button size="icon-sm" variant="ghost" aria-label="Download POD" onClick={() => void downloadPod(job, p)}>
                <FileDown />
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const exportData = () => ({
    filename: "xdrive-pod-register-demo",
    title: "POD register",
    header: ["Job", "Customer", "Stop", "Status", "Exception", "Recipient", "Captured (UTC)", "Photos", "Signature", "Device location", "Evidence source"],
    rows: rows.map((p) => {
      const j = index.jobById.get(p.jobId);
      const ev = evidenceSummary(p);
      return [j?.reference, j?.customer, p.location.city, POD_STATUS[p.status].label, p.exception, p.recipientName, p.capturedAt, p.photos.length, ev.signature, ev.location, ev.storage];
    }),
  });

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title="Proof of Delivery"
        description="One record per completed drop: recipient, signature, photos, time and device location where permitted. Failed and not-delivered drops are recorded on the stop. Evidence captured here stays in this browser session; no storage is connected."
        actions={
          <ExportMenu table={exportData} disabled={rows.length === 0} />
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Captured" value={formatNumber(captured)} icon={FileSignature} tone="success" />
        <KpiCard label="Awaiting capture" value={formatNumber(counts.awaiting ?? 0)} icon={TimerReset} tone="warning" />
        <KpiCard label="Exceptions" value={formatNumber(exceptions.length)} icon={ShieldAlert} tone="danger" hint={`${counts.disputed ?? 0} unresolved`} />
        <KpiCard label="With device location" value={data.pods.length ? formatPct((located / data.pods.length) * 100) : null} icon={MapPinCheck} tone="info" hint={`${recorded} captured this session`} />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Job, customer, recipient, city…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All stops", count: data.pods.length },
            { value: "awaiting", label: "Awaiting", count: counts.awaiting ?? 0 },
            { value: "captured", label: "Captured", count: captured },
            { value: "disputed", label: "Disputed", count: counts.disputed ?? 0 },
            { value: "exceptions", label: "Exceptions", count: exceptions.length },
          ]}
        />
        <DataTable rows={rows} columns={columns} rowKey={(p) => p.id} onRowClick={(p) => setJobId(p.jobId)} />
      </Panel>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
      <PodCaptureDialog pod={capture} onClose={() => setCapture(null)} />
    </PageContainer>
  );
}

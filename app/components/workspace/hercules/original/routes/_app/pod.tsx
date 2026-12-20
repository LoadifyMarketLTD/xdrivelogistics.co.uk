'use client';
import { useState } from "react";
import { Camera, FileSignature, MapPinCheck, PenLine, ShieldAlert, TimerReset } from "lucide-react";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Button } from "../../components/ui/button";
import ExportMenu from "../../components/export-menu";
import { formatDateTime, formatNumber } from "../../lib/format";
import { adaptPod, POD_STATUS, type ProofOfDelivery, type PodPageProps, type Filter } from "../../adapters/pod-ops";
export default function PodPage(props: PodPageProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const { data, index, rows, counts, exceptions, captured, available } = adaptPod(props.workspace, filter, search);
  const metric = (n: number) => available ? formatNumber(n) : null;
  const columns: Column<ProofOfDelivery>[] = [
    { key: "job", header: "Job", cell: (p) => <span className="font-mono text-xs font-medium">{index.jobById.get(p.jobId)?.reference}</span>, sortValue: (p) => index.jobById.get(p.jobId)?.reference ?? "" },
    {
      key: "stop",
      header: "Delivery stop",
      cell: (p) => {
        return (
          <div className="flex flex-col">
            <span className="font-medium">{p.location.city}</span>
            <span className="text-xs text-muted-foreground">{p.collection} to {p.location.city}</span>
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
            <span className="flex items-center gap-1"><MapPinCheck className="size-3.5" />Location unavailable</span>
          </div>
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
            <StatusBadge tone="neutral" dot={false}>{p.jobStatus}</StatusBadge>
          </div>
          {p.exceptionLabel ? <span className="max-w-48 truncate text-[11px] text-xd-danger">{p.exceptionLabel}</span> : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      align: "right",
      cell: (p) => {
        return (
          <div className="flex flex-wrap justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            {p.photos.map((path, i) => <Button key={path} size="sm" variant="secondary" disabled={props.openingKey===p.jobId+":"+i} onClick={()=>props.onEvidence(p.jobId,path,i)}>{props.openingKey===p.jobId+":"+i?"Opening...":"Evidence "+(i+1)}</Button>)}
            {p.hasAnyEvidence ? <Button size="sm" variant="secondary" onClick={()=>props.onView(p.jobId)}>View POD</Button> : null}
            <Button size="sm" variant="ghost" onClick={()=>props.onJob(p.jobId)}>Open Job Sheet</Button>
          </div>
        );
      },
    },
  ];
  const exportData = () => ({
    filename: "xdrive-pod-register",
    title: "POD register",
    sheetName:"POD", subtitle:"XDrive Logistics | Visible POD records",
    header: ["Job", "Customer", "Stop", "Status", "Exception", "Recipient", "Captured (UTC)", "Photos", "Signature", "Device location", "Evidence source"],
    rows: rows.map((p) => {
      const j = index.jobById.get(p.jobId);
      return [j?.reference, j?.customer, p.location.city, POD_STATUS[p.status].label, p.exceptionLabel, p.recipientName, p.capturedAt, p.photos.length, p.signature ? "Recorded" : "Not recorded", "Unavailable", "XDrive record"];
    }),
  });
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title="Proof of Delivery"
        description="Recorded delivery-stage jobs and proof of delivery. Per-stop evidence and device location are not supplied by this register; open the job sheet for the authoritative job details."
        actions={
          <><Button variant="secondary" disabled={props.workspace.loading} onClick={props.onRefresh}>{props.workspace.loading?"Refreshing...":"Refresh"}</Button><ExportMenu ariaLabel="Export POD register" table={exportData} disabled={!available || rows.length === 0} /></>
        }
      />
      {props.workspace.error && <p role="alert">{props.workspace.error}</p>}{props.error && <p role="alert">{props.error}</p>}{!available&&!props.workspace.loading&&<p role="status">POD data is incomplete or unavailable. Totals and export are withheld.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Captured" value={metric(captured)} hint="Canonical POD complete" icon={FileSignature} tone="success" />
        <KpiCard label="Awaiting capture" value={metric(counts.awaiting ?? 0)} icon={TimerReset} tone="warning" />
        <KpiCard label="Exceptions" value={metric(exceptions.length)} icon={ShieldAlert} tone="danger" hint={available?String(counts.disputed)+" unresolved":undefined} />
        <KpiCard label="With device location" value={null} icon={MapPinCheck} tone="info" hint="Location not supplied by this register" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Job, customer, recipient, city..."
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All jobs", count: available?data.pods.length:undefined },
            { value: "awaiting", label: "Awaiting", count: available?counts.awaiting:undefined },
            { value: "captured", label: "Captured", count: available?captured:undefined },
            { value: "disputed", label: "Disputed", count: available?counts.disputed:undefined },
            { value: "exceptions", label: "Exceptions", count: available?exceptions.length:undefined },
            { value: "not_required", label: "Not required", count: available?counts.not_required:undefined },
          ]}
        />
        <DataTable rows={rows} columns={columns} rowKey={(p) => p.id} onRowClick={(p) => props.onJob(p.jobId)} pageSize={20} emptyTitle={props.workspace.loading?"Loading POD register...":available?"No jobs match the selected filter.":"POD records unavailable."} />
      </Panel>
      {props.viewer}
    </PageContainer>
  );
}

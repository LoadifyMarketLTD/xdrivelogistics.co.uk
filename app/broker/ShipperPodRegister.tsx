'use client';
import { useState, type ReactNode } from "react";
import type { WorkspaceJob } from "../components/workspace/useCompanyWorkspaceData";
import { canonicalPodEvidence } from "../../lib/pod/canonicalPodEvidence";
import { workspaceJobPresentationStatus } from "../../lib/jobs/workspaceJobStage";
import { podReference, matchesPodFilter, type PodFilter } from "../components/workspace/hercules/pod-model";
import { Camera, FileSignature, MapPinCheck, PenLine, ShieldAlert, TimerReset } from "lucide-react";
import DataTable, { type Column } from "../components/workspace/hercules/original/components/data-table";
import KpiCard from "../components/workspace/hercules/original/components/kpi-card";
import PageContainer from "../components/workspace/hercules/original/components/page-container";
import PageHeader from "../components/workspace/hercules/original/components/page-header";
import Panel from "../components/workspace/hercules/original/components/panel";
import StatusBadge from "../components/workspace/hercules/original/components/status-badge";
import TableToolbar from "../components/workspace/hercules/original/components/table-toolbar";
import { Button } from "../components/workspace/hercules/original/components/ui/button";
import ExportMenu from "../components/workspace/hercules/original/components/export-menu";
import { formatDateTime, formatNumber } from "../components/workspace/hercules/original/lib/format";
import { adaptPod, POD_STATUS, type ProofOfDelivery, type PodPageProps, type Filter } from "../components/workspace/hercules/original/adapters/pod-ops";
export default function ShipperPodRegister(props: PodPageProps & { admittedEvidenceJobs: WorkspaceJob[]; renderReview?: (id: string) => ReactNode }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const { data, index, rows, counts, exceptions, available } = adaptPod(props.workspace, filter, search);
  // Preserve canonical evidence admitted by the shipper register even when
  // the job has not entered the original delivery-stage queue.
  const seen = new Set(data.pods.map(p=>p.jobId));
  for (const job of props.admittedEvidenceJobs) {
    if (!props.workspace.companyId || seen.has(job.id)) continue;
    seen.add(job.id);
    const pod = canonicalPodEvidence(job);
    const record:ProofOfDelivery={id:job.id,jobId:job.id,location:{city:job.delivery_location||job.delivery_postcode||'Not supplied'},collection:job.pickup_location||job.pickup_postcode||'Not supplied',recipientName:pod.recipientRecorded?job.client_signature_name??null:null,photos:pod.deliveryPhotos,signature:pod.signatureRecorded,capturedAt:Number.isFinite(Date.parse(job.pod_generated_at??''))?job.pod_generated_at??null:null,status:pod.state,exceptionLabel:['rejected','missing_requested'].includes(pod.state)?POD_STATUS[pod.state].label:null,jobStatus:workspaceJobPresentationStatus(job),hasAnyEvidence:pod.hasAnyEvidence};
    data.pods.push(record);
    index.jobById.set(job.id,{reference:podReference(job),customer:job.client_name||'Not supplied'});
    if (record.exceptionLabel) exceptions.push(record);
    if (pod.state==='rejected') counts.disputed++;
    if (pod.required&&!pod.complete) counts.awaiting++;
    if (pod.state==='not_required') counts.not_required++;
    const matchesSearch=[podReference(job),job.id,job.client_name,job.client_signature_name,job.pickup_location,job.pickup_postcode,job.delivery_location,job.delivery_postcode].some(v=>v?.toLowerCase().includes(search.trim().toLowerCase()));
    if ((filter==='disputed'?pod.state==='rejected':matchesPodFilter(job, filter as PodFilter))&&(!search.trim()||matchesSearch)) rows.push(record);
  }
  const completeIds=new Set(props.workspace.jobs.filter(job=>canonicalPodEvidence(job).complete).map(job=>job.id));
  const completeCount=data.pods.filter(p=>completeIds.has(p.jobId)).length;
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
            {completeIds.has(p.jobId) ? <Button size="sm" variant="secondary" onClick={()=>props.onView(p.jobId)}>View POD</Button> : null}
            <Button size="sm" variant="ghost" onClick={()=>props.onJob(p.jobId)}>Open Job Sheet</Button>{props.renderReview?.(p.jobId)}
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
        <KpiCard label="Captured" value={metric(completeCount)} hint="Canonical POD complete" icon={FileSignature} tone="success" />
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
            { value: "captured", label: "Captured", count: available?completeCount:undefined },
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

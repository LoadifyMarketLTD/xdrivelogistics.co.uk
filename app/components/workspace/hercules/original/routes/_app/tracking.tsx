'use client';
import type { ReactNode } from "react";

import { CircleDot, Clock, MapPin, PackageCheck, Truck } from "lucide-react";
import { Button } from "../../components/ui/button";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { trackingMetrics, trackingStageIndex, type TrackingRow } from "../../../tracking-model";
import { workspaceJobOperationalLabel } from "../../../../../../../lib/jobs/workspaceJobStage";
import { matches } from "../../lib/collections";
import { formatNumber, formatDateTime } from "../../lib/format";

import { cn } from "../../lib/utils";


const STAGES = [
  { label: "Allocated / accepted", icon: CircleDot, statuses: ["accepted"] },
  { label: "To collection", icon: Truck, statuses: ["to_collection", "at_collection"] },
  { label: "Loaded", icon: PackageCheck, statuses: ["collected"] },
  { label: "To delivery", icon: MapPin, statuses: ["in_transit", "at_delivery", "delayed"] },
  // Drops resolved but POD outstanding is not delivered (D1).
  { label: "POD due", icon: CircleDot, statuses: ["pod_pending"] },
  { label: "Delivered", icon: PackageCheck, statuses: ["delivered"] },
] as const;

export type OriginalTrackingProps = {
  rows:TrackingRow[]; allRows:TrackingRow[]; available:boolean; loading:boolean; error?:string; search:string; onSearch:(value:string)=>void;
  controls?:ReactNode; onRefresh:()=>void; selected:string|null; onOpen:(id:string)=>void; renderDetails?:(id:string)=>ReactNode;
  children?:ReactNode; description?:ReactNode; meta?:ReactNode; actionLabel?:string; actionHref?:(id:string)=>string;
};
const time=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?formatDateTime(value):"Not supplied";
export default function TrackingPage({rows:input,allRows,available,loading,error,search,onSearch,controls,onRefresh,selected,onOpen,renderDetails,children,description,meta,actionLabel,actionHref}:OriginalTrackingProps) {
  const metrics=trackingMetrics(allRows,available);
  const rows=available?input.filter(({job,vehicle})=>matches(search,job.id,"XDL-"+job.id.slice(0,8),job.booking_reference,job.customer_reference,job.client_name,job.pickup_location,job.delivery_location,job.pickup_postcode,job.delivery_postcode,vehicle)).sort((a,b)=>Number(b.delayed)-Number(a.delayed)||String(a.etaAt??a.job.delivery_datetime??"").localeCompare(String(b.etaAt??b.job.delivery_datetime??""))):[];
  const value=(n:number|null)=>n===null?null:formatNumber(n);
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title="Collection and Delivery Tracking"
        description={description??"Milestone tracking for every consignment, from dispatch to signed delivery."} meta={meta} actions={<Button variant="secondary" disabled={loading} onClick={onRefresh}>{loading?"Refreshing...":"Refresh"}</Button>}
      />
      {error&&<p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Awaiting collection" value={value(metrics.awaiting)} icon={Truck} tone="info" />
        <KpiCard label="On the road" value={value(metrics.road)} icon={MapPin} />
        <KpiCard label="Running late" value={value(metrics.late)} icon={Clock} tone="danger" />
        <KpiCard label="Avg delay" value={metrics.delay} icon={Clock} tone="warning" hint="Delayed jobs with fresh ETA only" />
      </div>
      <Panel>
        <TableToolbar search={search} onSearch={onSearch} placeholder="Search tracking">{controls}<Button variant="secondary" size="sm" onClick={()=>onSearch("")}>Clear</Button></TableToolbar>
        <ul className="divide-y">
          {rows.map((row) => {
            const j=row.job, at=trackingStageIndex(j);
            const vehicle=row.vehicle;
            return (
              <li key={j.id}>
                <button
                  type="button"
                  onClick={() => onOpen(j.id)} aria-expanded={selected===j.id}
                  className="grid w-full cursor-pointer gap-4 px-4 py-4 text-left transition-colors hover:bg-muted/40 lg:grid-cols-[260px_1fr_140px] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{j.booking_reference||j.customer_reference||"XDL-"+j.id.slice(0,8).toUpperCase()}</span>
                      <StatusBadge tone={row.delayed?"danger":"neutral"}>{workspaceJobOperationalLabel(j)}</StatusBadge>{row.trackingState}
                    </div>
                    <p className="truncate pt-1 text-sm font-medium">{j.pickup_location||j.pickup_postcode||"Collection not supplied"} → {j.delivery_location||j.delivery_postcode||"Delivery not supplied"}</p>
                    <p className="truncate text-xs text-muted-foreground">{j.client_name} · {vehicle||j.vehicle_type}</p>
                  </div>
                  <ol className="flex items-center" aria-label="Operational milestones">
                    {STAGES.map((s, i) => {
                      const done = i <= at;
                      const current = i === at;
                      const late = current && row.delayed;
                      return (
                        <li key={s.label} aria-label={s.label} aria-current={current?"step":undefined} className={cn("flex items-center", i < STAGES.length - 1 && "flex-1")}>
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "flex size-7 items-center justify-center rounded-full border-2 bg-card",
                                done ? "border-primary text-primary" : "border-border text-muted-foreground/50",
                                current && "bg-primary text-primary-foreground",
                                late && "border-xd-danger bg-xd-danger text-white",
                              )}
                            >
                              <s.icon className="size-3.5" />
                            </span>
                            <span className={cn("hidden text-[10px] whitespace-nowrap sm:block", done ? "text-foreground" : "text-muted-foreground")}>
                              {s.label}
                            </span>
                          </div>
                          {i < STAGES.length - 1 ? (
                            <span className={cn("mx-1 h-0.5 flex-1 rounded sm:mb-4", i < at ? "bg-primary" : "bg-border")} />
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="lg:text-right">
                    <p className="text-xs text-muted-foreground">{row.etaAt?(row.etaFresh?"ETA":"Last known ETA"):"ETA unavailable"}</p>
                    <p className={cn("text-lg font-semibold tabular-nums", row.delayed && "text-xd-danger")}>{time(row.etaAt)}</p>
                    {j.delivery_datetime ? (
                      <p className={cn("text-xs",row.delayed?"text-xd-danger":"text-muted-foreground")}>booked {time(j.delivery_datetime)}</p>
                    ) : null}
                  </div>
                </button>
                {row.detail&&<p className="px-4 text-xs text-muted-foreground">{row.detail}</p>}{selected===j.id&&renderDetails&&<div className="border-t p-4">{actionLabel&&actionHref&&<a href={actionHref(j.id)} className="text-primary underline">{actionLabel}</a>}{renderDetails(j.id)}</div>}
              </li>
            );
          })}
          {rows.length === 0 ? <li className="p-10 text-center text-sm text-muted-foreground">{loading?"Loading tracking...":available?"No consignments match.":"Tracking data unavailable."}</li> : null}
        </ul>
      </Panel>
      {children}
    </PageContainer>
  );
}

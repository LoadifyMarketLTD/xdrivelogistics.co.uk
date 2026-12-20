'use client';
import type { ReactNode } from "react";
import { CheckCircle2, Truck, UserX, XCircle } from "lucide-react";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import RouteCell from "../../components/route-cell";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { formatMoney, formatNumber } from "../../lib/format";
import type { JobRow as Job } from "../../../../../../../lib/jobs/jobOperationalContract";
import { matchesHerculesJobGroup, type HerculesJobsProps, type HerculesJobGroup as Filter } from "../../../jobs";
import { canonicalWorkspaceJobStatus, classifyWorkspaceJobStage } from "../../../../../../../lib/jobs/workspaceJobStage";
import { Button } from "../../components/ui/button";
import type { Tone } from "../../lib/status";
const FILTER_LABEL: Record<Filter, string> = { active: "Active", awaiting: "Awaiting driver", live: "On the road", completed: "Completed", exceptions: "Exceptions", all: "All" };
type Props = HerculesJobsProps & { allFilteredJobs:Job[]; value:(j:Job)=>number|null; onOpen:(id:string)=>void; controls?:ReactNode; advancedControls?:ReactNode; sheet?:ReactNode; expanded?:boolean; details:(j:Job)=>ReactNode; };
const text=(s:string)=>s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const status=(j:Job)=>text(canonicalWorkspaceJobStatus(j.status)||j.status);
const tone=(j:Job):Tone=>{const stage=classifyWorkspaceJobStage({status:j.status,assigned_driver_id:j.assignedDriverId,awarded_carrier_company_id:j.awarded_carrier_company_id});return stage==='completed'?'success':stage==='cancelled'||stage==='disputed'?'danger':stage==='awarded'?'warning':'primary';};
const place=(p:Job['pickup'])=>({city:p.location||p.postcode||'Not supplied',region:p.postcode||''});
export default function JobsPage(p:Props) {
  const rows=p.allFilteredJobs;
  const count = (f: Filter) => p.allJobs===null?undefined:p.allJobs.filter(j=>matchesHerculesJobGroup(j,f)).length;
  const metric=(f:Filter)=>{const n=count(f);return n===undefined?null:formatNumber(n);};
  const driverName = (j: Job) => p.drivers.find(d=>d.id===j.assignedDriverId)?.displayName??(j.assignedDriverId?'Assigned driver':undefined);
  const columns: Column<Job>[] = [
    { key: "ref", header: "Job", cell: (j) => <button type="button" className="font-mono text-xs font-medium" aria-label={"Open job "+j.jobRef} onClick={e=>{e.stopPropagation();p.onOpen(j.id)}}>{j.jobRef}</button>, sortValue: (j) => j.jobRef },
    { key: "customer", header: "Customer", cell: (j) => <span className="font-medium">{j.client.name}</span>, sortValue: (j) => j.client.name, className: "max-lg:hidden" },
    { key: "route", header: "Route", cell: (j) => <RouteCell origin={place(j.pickup)} destination={place(j.delivery)} /> },
    {
      key: "carrier",
      header: "Carrier / driver",
      className: "max-xl:hidden",
      cell: (j) => (
        <div className="flex flex-col">
          <span>{j.awarded_carrier_company_id?"Carrier awarded":"Carrier not recorded"}</span>
          <span className={driverName(j) ? "text-xs text-muted-foreground" : "text-xs font-medium text-[#8A5A00]"}>{driverName(j) ?? "Driver not assigned"}</span>
        </div>
      ),
    },
    { key: "collect", header: "Collection", cell: (j) => [j.pickup.date,j.pickup.time].filter(Boolean).join(" ")||"Not set", sortValue: (j) => j.pickup.date?j.pickup.date+"T"+j.pickup.time:null, className: "max-md:hidden" },
    { key:"value",header:"Value",align:"right",cell:(j)=>{const value=p.value(j);return value===null?<span className="text-xs text-muted-foreground">Unavailable</span>:formatMoney(Math.round(value*100));},sortValue:j=>p.value(j) },
    { key: "status", header: "Status", cell: (j) => <StatusBadge tone={tone(j)}>{status(j)}</StatusBadge>, sortValue: (j) => j.status },
  ];
  return (
    <PageContainer>
      <PageHeader
        eyebrow={p.myLoadsView?"Freight exchange":"Operations"}
        title={p.myLoadsView?"My loads":"My Jobs"}
        description={p.myLoadsView?"Loads owned by your company, from creation through completion.":"Every booking from award to delivery. Award and driver assignment are separate steps: open a job to assign, progress, capture POD or invoice."} actions={p.canCreateJob!==false?<Button disabled={p.newJobDisabled} onClick={p.onNewJob}>+ New Job</Button>:null}
      />
      {p.hasSupabaseSession===false&&<p role="status">Sign in to access live job records.</p>}
      {p.companyError&&<p role="alert">{p.companyError}{p.onRetryCompany&&<Button variant="secondary" onClick={p.onRetryCompany}>Retry</Button>}</p>}
      {p.dbError&&<p role="alert">{p.dbError}{p.onDismissDbError&&<Button variant="secondary" onClick={p.onDismissDbError}>Dismiss</Button>}</p>}
      {p.flowMessage&&<p role="status">{p.flowMessage}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Awaiting driver" value={metric("awaiting")} icon={UserX} tone="accent" />
        <KpiCard label="On the road" value={metric("live")} icon={Truck} />
        <KpiCard label="Completed" value={metric("completed")} icon={CheckCircle2} tone="success" />
        <KpiCard label="Failed, partial or cancelled" value={metric("exceptions")} icon={XCircle} tone="danger" />
      </div>
      <Panel>
        <TableToolbar
          search={p.searchTerm}
          onSearch={p.onSearchTermChange}
          placeholder="Job, customer, carrier, driver…"
          value={p.group}
          onChange={p.onGroupChange}
          filters={(Object.keys(FILTER_LABEL) as Filter[]).map((f) => ({ value: f, label: FILTER_LABEL[f], count: count(f) }))}>{p.controls}</TableToolbar>
        {p.advancedControls}<DataTable rows={rows} columns={columns} rowKey={(j) => j.id} onRowClick={(j) => p.onOpen(j.id)} initialSort={{ key: "collect", dir: "asc" }} pageSize={p.perPage} pageIndex={p.page} onPageIndexChange={p.onPageChange} renderExpandedRow={p.expanded?p.details:undefined} boundaryControls emptyTitle={p.allJobs===null?"Job records unavailable or incomplete.":"No jobs match the current filters."} />
      </Panel>
      {p.sheet}
    </PageContainer>
  );
}

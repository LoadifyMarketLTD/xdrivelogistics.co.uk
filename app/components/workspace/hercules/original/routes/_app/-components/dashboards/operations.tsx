'use client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,Clock,FileWarning,Gauge,Truck,UserX,Users,Wrench} from 'lucide-react';
import PageContainer from "../../../../components/page-container";
import PageHeader from "../../../../components/page-header";
import KpiCard from "../../../../components/kpi-card";
import Panel from "../../../../components/panel";
import StatusBadge from "../../../../components/status-badge";
import JobList from "../../../../components/job-list";
import AlertItem from "../../../../components/alert-item";
import type {DashboardJob} from "../../../../components/job-list";
import type {DashboardAlert} from "../../../../components/alert-item";
import {Button,buttonVariants} from "../../../../components/ui/button";
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from "../../../../components/ui/sheet";
import { Alert } from "../../../../components/ui/alert";
import {useCompanyWorkspaceData,type WorkspaceJob,type WorkspaceDataState} from "../../../../../../useCompanyWorkspaceData";
import {metricValue,unavailable,exceptionStatuses,when} from "../../../../../../AdminDashboardShared";
import {classifyWorkspaceJobStage,isCompanyExecutionJob,normalizedJobStatus,workspaceJobOperationalLabel} from "../../../../../../../../../lib/jobs/workspaceJobStage";
import {isCapabilityAllowedForPath} from "../../../../../../../../../lib/roleCapabilities";
import FleetPositionMap from "../../../../../../../../admin/fleet/FleetPositionMap";
import {tone,ref,place} from "../../../../../my-loads-detail-adapter";
import "../../../../hercules-source-scoped.css";

const DAY = 86_400_000;
const normalise = (value: unknown) => String(value ?? '').trim().toLowerCase();
const isException = (job: WorkspaceJob) => exceptionStatuses.has(normalizedJobStatus(job));
const isActive = (job: WorkspaceJob) => ['allocated','in_progress'].includes(classifyWorkspaceJobStage(job));
const jobRoute = (job: WorkspaceJob) => (job.pickup_postcode || job.pickup_location || 'Collection not set') + ' → ' + (job.delivery_postcode || job.delivery_location || 'Delivery not set');
const jobRef = (job: WorkspaceJob) => job.booking_reference || job.load_reference || job.customer_reference || job.id;
const exactMetric = (data: WorkspaceDataState, keys: Parameters<typeof metricValue>[1], value: () => string | number) => {
  if (data.loading) return null;
  if (keys.some(key=>data.datasets[key].limitedData)) return "Partial";
  const result = metricValue(data, keys, value);
  return result === '-' ? null : result;
};


/** Fleet Manager and Dispatcher share live operations; their focus differs. */
export default function OperationsDashboard({ focus }: { focus: "fleet" | "dispatch" }) {
  const data=useCompanyWorkspaceData();
  const [selected,setSelected]=useState<string|null>(null);
  const jobs=useMemo(()=>data.jobs.filter(job=>isCompanyExecutionJob(job,data.companyId)),[data.jobs,data.companyId]);
  const selectedJob=jobs.find(job=>job.id===selected)??null;
  const live=jobs.filter(job=>classifyWorkspaceJobStage(job)==='in_progress');
  const awaiting=jobs.filter(job=>classifyWorkspaceJobStage(job)==='awarded'||(classifyWorkspaceJobStage(job)==='open'&&(!job.assigned_driver_id||!job.vehicle_id)));
  const collections=jobs.filter(job=>{const date=Date.parse(job.pickup_datetime??'');return Number.isFinite(date)&&Math.abs(date-Date.now())<DAY&&['awarded','allocated','in_progress'].includes(classifyWorkspaceJobStage(job));});
  const exceptions=jobs.filter(isException);
  const available=data.drivers.filter(driver=>normalise(driver.status)==='active'&&normalise(driver.availability_status)==='available');
  const activeVehicleIds=new Set(jobs.filter(isActive).map(job=>job.vehicle_id).filter(Boolean));
  const activeVehicles=data.vehicles.filter(vehicle=>activeVehicleIds.has(vehicle.id));
  // The existing projection explicitly lacks verified maintenance/service status and hours.
  // Do not infer roadworthiness or driver hours from assignments.
  const docs=[...data.driverDocuments,...data.vehicleDocuments].filter(doc=>{const date=Date.parse(doc.expiry_date??'');return Number.isFinite(date)&&date>=Date.now()&&date-Date.now()<21*DAY;});
  const latest=useMemo(()=>{const result=new Map<string,WorkspaceDataState['locations'][number]>();for(const location of data.locations){const old=result.get(location.driver_id);if(!old||String(location.recorded_at??location.updated_at??'')>String(old.recorded_at??old.updated_at??''))result.set(location.driver_id,location);}return result;},[data.locations]);
  const stale=data.drivers.filter(driver=>normalise(driver.status)==='active'&&(!latest.get(driver.id)||!(Date.now()-Date.parse(latest.get(driver.id)?.recorded_at??latest.get(driver.id)?.updated_at??'')<=20*60_000)));
  const points=data.drivers.flatMap(driver=>{const location=latest.get(driver.id);if(!location||!Number.isFinite(location.lat)||!Number.isFinite(location.lng))return [];return [{driverId:driver.id,driverName:driver.display_name??driver.email??'Driver',lat:location.lat,lng:location.lng,jobId:location.job_id,timestamp:location.recorded_at??location.updated_at,stale:stale.some(d=>d.id===driver.id)}];});
  const setJobId=setSelected;
  const incompleteJobs=unavailable(data,['jobs']);
  const mapUnavailable=unavailable(data,['drivers','locations']);
  const metric=(keys:Parameters<typeof metricValue>[1],value:()=>string|number)=>{const result=exactMetric(data,keys,value);return result===null?null:String(result);};
  const title=focus==='fleet'?'Fleet Dashboard':'Dispatch Dashboard';
  const role=focus==='fleet'?'fleet_manager':'dispatcher';
  const permitted=(href:string)=>isCapabilityAllowedForPath(href,'company_staff',{workspaceRole:role});

  const list=(rows:WorkspaceJob[]):DashboardJob[]=>rows.map(j=>({id:j.id,reference:ref(j),statusLabel:workspaceJobOperationalLabel(j),tone:tone(j),origin:place(j.pickup_location,j.pickup_postcode).city,destination:place(j.delivery_location,j.delivery_postcode).city,collectionAt:j.pickup_datetime,driverName:j.assigned_driver_id?"Driver assigned":null,etaAt:null,dropCount:null}));
  const alerts:DashboardAlert[]=[...exceptions.slice(0,3).map(j=>({id:j.id,severity:"critical" as const,title:jobRef(j),detail:workspaceJobOperationalLabel(j),at:j.updated_at,jobId:j.id})),...(!mapUnavailable?stale.slice(0,5).map(d=>({id:d.id,severity:"warning" as const,title:d.display_name??d.email??"Driver",detail:"Missing or stale position",at:null,href:"/admin/fleet/positions"})):[])];
  const missing=(message:string)=>incompleteJobs?"Job data unavailable":message;
  const linkClass="cursor-pointer text-xs font-medium text-primary hover:underline";
  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader eyebrow={focus==="fleet"?"Fleet Manager workspace":"Dispatcher workspace"} title={title} description={focus==="fleet"?"Utilisation, roadworthiness, driver hours and fleet compliance.":"Allocate drivers, watch live progress and clear exceptions."} actions={<Button variant="outline" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>}/>
      {data.error&&<Alert variant="destructive">{data.error}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {focus === "dispatch" ? (
          <>
            <KpiCard label="Need a driver" value={metric(["jobs"],()=>awaiting.length)} icon={UserX} tone="accent" to="/admin/fleet/assignments" />
            <KpiCard label="Collections today" value={metric(["jobs"],()=>collections.length)} icon={Clock} tone="info" to="/admin/diary" />
            <KpiCard label="On the road" value={metric(["jobs"],()=>live.length)} icon={Truck} to="/admin/fleet/positions" />
            <KpiCard label="Exceptions" value={metric(["jobs"],()=>exceptions.length)} icon={AlertTriangle} tone="danger" to="/admin/incidents" />
            <KpiCard label="Available drivers" value={metric(["drivers"],()=>available.length)} icon={Users} tone="success" to="/admin/drivers" />
            <KpiCard label="POD outstanding" value={metric(["jobs"],()=>jobs.filter(j=>classifyWorkspaceJobStage(j)==="completed"&&j.pod_required===true&&j.pod_generated===false).length)} icon={FileWarning} tone="warning" hint="Required POD not generated" to="/admin/pod" />
          </>
        ) : (
          <>
            <KpiCard valueWrap label="Fleet utilisation" value={metric(["jobs","vehicles"],()=>data.vehicles.length?Math.round(activeVehicles.length/data.vehicles.length*100)+"%":"Not applicable")} icon={Gauge} to="/admin/fleet" />
            <KpiCard label="Vehicles active" value={metric(["jobs","vehicles"],()=>activeVehicles.length+"/"+data.vehicles.length)} icon={Truck} tone="info" to="/admin/fleet/vehicles" />
            <KpiCard label="Off road" value={null} icon={Wrench} tone="warning" to="/admin/fleet/maintenance" />
            <KpiCard label="Service due 21d" value={null} icon={Wrench} tone="accent" to="/admin/fleet/maintenance" />
            <KpiCard label="Documents expiring" value={metric(["driverDocuments","vehicleDocuments"],()=>docs.length)} icon={FileWarning} tone="danger" to="/admin/fleet/compliance" />
            <KpiCard label="Available drivers" value={metric(["drivers"],()=>available.length)} icon={Users} tone="success" to="/admin/fleet/availability" />
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Live operations" description={mapUnavailable?"Live position data incomplete or unavailable":points.length+" recorded positions"} bodyClassName="overflow-hidden rounded-b-xl" actions={<Link href="/admin/fleet/positions" className="cursor-pointer text-xs font-medium text-primary hover:underline">Open map</Link>}>
          {mapUnavailable?<p className="p-6 text-center text-sm text-muted-foreground">Live map source unavailable.</p>:<FleetPositionMap points={points} selectedDriverId={null} height={340}/>}
        </Panel>
        {focus === "dispatch" ? (
          <Panel title="Allocation queue" description="Awarded work waiting for a driver" actions={<Link href="/admin/fleet/assignments" className="cursor-pointer text-xs font-medium text-primary hover:underline">Jobs</Link>}>
            <JobList jobs={list(awaiting.slice(0,6))} onOpen={setJobId} empty={missing("Every booking has a driver.")} trailing={j=><Link className={linkClass} href={"/admin/fleet/assignments?job="+encodeURIComponent(j.id)}>Allocate</Link>} />
          </Panel>
        ) : (
          <Panel title="Workshop and roadworthiness" description="Recorded vehicle evidence; service and MOT status not confirmed" actions={<Link className={linkClass} href="/admin/fleet/maintenance">Maintenance</Link>}>
            <ul className="divide-y">
              {data.vehicles.slice(0,7).map(v=>(
                <li key={v.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-mono text-xs font-semibold">{v.reg_plate??"Registration unavailable"}</span>
                    <span className="truncate text-xs text-muted-foreground">{[v.make,v.model].filter(Boolean).join(" ")||v.type||"Vehicle"}</span>
                  </span>
                  <Link className={linkClass} href="/admin/fleet/vehicles">View</Link>
                </li>
              ))}
            </ul>
            {!data.vehicles.length&&<p className="p-6 text-center text-sm text-muted-foreground">{unavailable(data,["vehicles"])?"Vehicle data unavailable":"No vehicles recorded."}</p>}
          </Panel>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Exceptions" description="Delays and failed stops" className="xl:col-span-1">
          <JobList jobs={list(exceptions)} onOpen={setJobId} empty={missing("No exceptions right now.")} />
        </Panel>
        <Panel title="Driver board" description="Driver status and availability" className="xl:col-span-1">
          <ul className="divide-y">
            {!data.drivers.length&&<li className="p-6 text-center text-sm text-muted-foreground">{unavailable(data,["drivers"])?"Driver data unavailable":"No drivers recorded."}</li>}
            {data.drivers.slice(0, 7).map((d) => (
              <li key={d.id} className="space-y-1.5 px-4 py-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{d.display_name??d.email??"Driver"}</span>
                  <StatusBadge tone={normalise(d.availability_status)==="available"?"success":"neutral"}>{d.availability_status??d.status??"Unavailable"}</StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground">Driving hours unavailable</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Operational alerts" description="Recorded exceptions and stale tracking" actions={<Link href="/admin/action-centre" className="cursor-pointer text-xs font-medium text-primary hover:underline">View all</Link>}>
          <div className="divide-y">
            {!alerts.length&&<p className="p-6 text-center text-sm text-muted-foreground">{missing("No recorded job exceptions.")}</p>}
            {mapUnavailable&&<p className="px-4 py-3 text-xs text-muted-foreground">Tracking alerts unavailable.</p>}
            {alerts.slice(0,5).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
            {focus==="fleet"&&<div className="p-4"><Link className={linkClass} href="/admin/fleet/compliance">Review document alerts</Link></div>}
          </div>
        </Panel>
      </div>
      <Panel title="Operational registers" description="XDrive allocation, resources and supporting workflows">
        <div className="flex flex-wrap gap-2 p-4">{[["Diary","/admin/diary"],["Jobs","/admin/jobs"],["Assignments","/admin/fleet/assignments"],["Active jobs","/admin/fleet/active-jobs"],["Vehicles","/admin/vehicles"],["Drivers","/admin/drivers"],["Live positions","/admin/fleet/positions"],["Incidents","/admin/incidents"],...(focus==="fleet"?[["Maintenance","/admin/fleet/maintenance"],["Compliance","/admin/fleet/compliance"],["Availability","/admin/fleet/availability"],["Return journeys","/admin/fleet/returns"],["Fleet resources","/admin/fleet/resources"],["Freight Vision","/admin/freight-vision"],["Messages","/admin/messages"],["Event Log","/admin/event-log"]]:[])].filter(([,href])=>permitted(href)).map(([label,href])=><Link href={href} key={href} className={buttonVariants({variant:"outline"})}>{label}</Link>)}</div>
      </Panel>
      <Sheet open={!!selectedJob} onOpenChange={open=>!open&&setSelected(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:sm:max-w-xl">
          {selectedJob&&<><SheetHeader className="border-b p-5"><SheetTitle>{jobRef(selectedJob)}</SheetTitle><SheetDescription>{jobRoute(selectedJob)}</SheetDescription></SheetHeader><div className="space-y-4 p-5"><Link className={buttonVariants({variant:"outline"})} href={"/admin/jobs/"+encodeURIComponent(selectedJob.id)}>Open full job</Link><dl className="space-y-3 text-sm"><div><dt>Status</dt><dd>{workspaceJobOperationalLabel(selectedJob)}</dd></div><div><dt>Collection</dt><dd>{when(selectedJob.pickup_datetime)}</dd></div><div><dt>Delivery</dt><dd>{when(selectedJob.delivery_datetime)}</dd></div><div><dt>Vehicle required</dt><dd>{selectedJob.vehicle_type??"Not set"}</dd></div></dl></div></>}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}

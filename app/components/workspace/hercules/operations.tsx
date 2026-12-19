'use client';

// Adapted from Hercules routes/_app/-components/dashboards/operations.tsx.
// This is the live XDrive role dashboard, not a demo provider.
import { useMemo, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { AlertTriangle, Clock, FileWarning, Gauge, Truck, UserX, Users, Wrench } from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import { AlertBanner, StatusBadge } from '../WorkspaceUI';
import { useCompanyWorkspaceData, type WorkspaceJob, type WorkspaceDataState } from '../useCompanyWorkspaceData';
import { metricValue, unavailable, exceptionStatuses, when } from '../AdminDashboardShared';
import { classifyWorkspaceJobStage, isCompanyExecutionJob, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import FleetPositionMap from '../../../admin/fleet/FleetPositionMap';
import { isCapabilityAllowedForPath } from '../../../../lib/roleCapabilities';
import './role-dashboards.css';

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
const rowClass = 'hercules-role-row';

function JobList({jobs, onOpen, empty, allocation = false}: {jobs: WorkspaceJob[];onOpen:(job: WorkspaceJob)=>void;empty:string;allocation?:boolean}) {
  if (!jobs.length) return <p className="hercules-role-empty">{empty}</p>;
  return <ul className="hercules-role-list">{jobs.slice(0,7).map(job=><li key={job.id} className={rowClass}>
    <button type="button" className="hercules-role-row-button" onClick={()=>onOpen(job)}><strong>{jobRoute(job)}</strong><small>{jobRef(job)} · {when(job.pickup_datetime)}</small></button>
    {allocation?<Link className="hercules-role-link" href={'/admin/fleet/assignments?job='+encodeURIComponent(job.id)}>Allocate</Link>:<StatusBadge value={workspaceJobOperationalLabel(job)}/>}
  </li>)}</ul>;
}

function JobSheet({job, close}: {job: WorkspaceJob|null;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const node=dialog.current;if(!node)return;if(job&&!node.open)node.showModal();if(!job&&node.open)node.close();},[job]);
  return <dialog ref={dialog} aria-label="Job details" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}} className="hercules-role-sheet">
    {job&&<><div className="hercules-role-sheet-head"><div><strong>{jobRef(job)}</strong><p>{jobRoute(job)}</p></div><button type="button" onClick={close} aria-label="Close job details">Close</button></div><div className="p-4"><Link className="hercules-role-link" href={'/admin/jobs/'+encodeURIComponent(job.id)}>Open full job</Link><dl className="hercules-role-links"><div><dt>Status</dt><dd>{workspaceJobOperationalLabel(job)}</dd></div><div><dt>Collection</dt><dd>{when(job.pickup_datetime)}</dd></div><div><dt>Delivery</dt><dd>{when(job.delivery_datetime)}</dd></div><div><dt>Vehicle required</dt><dd>{job.vehicle_type??"Not set"}</dd></div></dl></div></>}
  </dialog>;
}

export default function OperationsDashboard({focus}:{focus:'fleet'|'dispatch'}) {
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
  const open=(job: WorkspaceJob)=>setSelected(job.id);
  const incompleteJobs=unavailable(data,['jobs']);
  const mapUnavailable=unavailable(data,['drivers','locations']);
  const metric=(keys:Parameters<typeof metricValue>[1],value:()=>string|number)=>exactMetric(data,keys,value);
  const title=focus==='fleet'?'Fleet Dashboard':'Dispatch Dashboard';
  const role=focus==='fleet'?'fleet_manager':'dispatcher';
  const permitted=(href:string)=>isCapabilityAllowedForPath(href,'company_staff',{workspaceRole:role});
  return <PageContainer className="hercules-role-dashboard">
    <PageHeader eyebrow={focus==='fleet'?'Fleet Manager workspace':'Dispatcher workspace'} title={title} description={focus==='fleet'?'Utilisation, roadworthiness, driver hours and fleet compliance.':'Allocate drivers, watch live progress and clear exceptions.'} actions={<button type="button" className="hercules-role-action" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</button>}/>
    {data.error&&<AlertBanner>{data.error}</AlertBanner>}
    <div className="hercules-role-kpis">
      {focus==='dispatch'?<>
        <KpiCard label="Need a driver" value={metric(['jobs'],()=>awaiting.length)} icon={<UserX size={16}/>} tone="accent" to="/admin/fleet/assignments"/>
        <KpiCard label="Collections today" value={metric(['jobs'],()=>collections.length)} icon={<Clock size={16}/>} tone="info" to="/admin/diary"/>
        <KpiCard label="On the road" value={metric(['jobs'],()=>live.length)} icon={<Truck size={16}/>} to="/admin/fleet/positions"/>
        <KpiCard label="Exceptions" value={metric(['jobs'],()=>exceptions.length)} icon={<AlertTriangle size={16}/>} tone="danger" to="/admin/incidents"/>
        <KpiCard label="Available drivers" value={metric(['drivers'],()=>available.length)} icon={<Users size={16}/>} tone="success" to="/admin/drivers"/>
        <KpiCard label="POD outstanding" value={metric(['jobs'],()=>jobs.filter(job=>classifyWorkspaceJobStage(job)==='completed'&&job.pod_required===true&&job.pod_generated===false).length)} icon={<FileWarning size={16}/>} tone="warning" hint="Required POD not generated" to="/admin/pod"/>
      </>:<>
        <KpiCard label="Fleet utilisation" value={metric(['jobs','vehicles'],()=>data.vehicles.length?Math.round(activeVehicles.length/data.vehicles.length*100)+'%':'Not applicable')} icon={<Gauge size={16}/>} to="/admin/fleet"/>
        <KpiCard label="Vehicles active" value={metric(['jobs','vehicles'],()=>activeVehicles.length+'/'+data.vehicles.length)} icon={<Truck size={16}/>} tone="info" to="/admin/fleet/vehicles"/>
        <KpiCard label="Off road" value={null} icon={<Wrench size={16}/>} tone="warning" to="/admin/fleet/maintenance"/>
        <KpiCard label="Service due 21d" value={null} icon={<Wrench size={16}/>} tone="accent" to="/admin/fleet/maintenance"/>
        <KpiCard label="Documents expiring" value={metric(['driverDocuments','vehicleDocuments'],()=>docs.length)} icon={<FileWarning size={16}/>} tone="danger" to="/admin/fleet/compliance"/>
        <KpiCard label="Available drivers" value={metric(['drivers'],()=>available.length)} icon={<Users size={16}/>} tone="success" to="/admin/fleet/availability"/>
      </>}
    </div>
    <div className="hercules-operations-primary">
      <Panel title="Live operations" description={mapUnavailable?'Live position data incomplete or unavailable':points.length+' recorded positions'} actions={<Link className="hercules-role-link" href="/admin/fleet/positions">Open map</Link>}>
        {mapUnavailable?<p className="hercules-role-empty">Live map source unavailable.</p>:<FleetPositionMap points={points} selectedDriverId={null} height={340}/>}
      </Panel>
      {focus==='dispatch'?<Panel title="Allocation queue" description="Awarded work waiting for a driver" actions={<Link className="hercules-role-link" href="/admin/fleet/assignments">Jobs</Link>}><JobList jobs={awaiting} onOpen={open} allocation empty={incompleteJobs?'Allocation data unavailable':'Every booking has a driver.'}/></Panel>:
        <Panel title="Workshop and roadworthiness" description="Recorded vehicle evidence; service and MOT status not confirmed" actions={<Link className="hercules-role-link" href="/admin/fleet/maintenance">Maintenance</Link>}>
          <ul className="hercules-role-list">{data.vehicles.slice(0,7).map(vehicle=><li key={vehicle.id} className={rowClass}><span><strong>{vehicle.reg_plate??'Registration unavailable'}</strong><small>{[vehicle.make,vehicle.model].filter(Boolean).join(' ')||vehicle.type||'Vehicle'}</small></span><Link className="hercules-role-link" href="/admin/fleet/vehicles">View</Link></li>)}</ul>
          {!data.vehicles.length&&<p className="hercules-role-empty">{unavailable(data,['vehicles'])?'Vehicle data unavailable':'No vehicles recorded.'}</p>}
        </Panel>}
    </div>
    <div className="hercules-operations-secondary">
      <Panel title="Exceptions" description="Delays and failed stops"><JobList jobs={exceptions} onOpen={open} empty={incompleteJobs?'Exception data unavailable':'No recorded exceptions.'}/></Panel>
      <Panel title="Driver board" description="Driver status and availability" actions={<Link className="hercules-role-link" href="/admin/drivers">Drivers</Link>}>
        <ul className="hercules-role-list">{data.drivers.slice(0,7).map(driver=><li key={driver.id} className={rowClass}><span><strong>{driver.display_name??driver.email??'Driver'}</strong><small>Driving hours unavailable</small></span><StatusBadge value={driver.availability_status??driver.status??'Unavailable'}/></li>)}</ul>
        {!data.drivers.length&&<p className="hercules-role-empty">{unavailable(data,['drivers'])?'Driver data unavailable':'No drivers recorded.'}</p>}
      </Panel>
      <Panel title="Operational alerts" description="Recorded exceptions and stale tracking" actions={<Link className="hercules-role-link" href="/admin/action-centre">View all</Link>}>
        <JobList jobs={exceptions.slice(0,3)} onOpen={open} empty={incompleteJobs?'Job alerts unavailable':'No recorded job exceptions.'}/>
        {!mapUnavailable&&stale.slice(0,5).map(driver=><div className={rowClass} key={driver.id}><span><strong>{driver.display_name??driver.email??'Driver'}</strong><small>Missing or stale position</small></span><Link className="hercules-role-link" href="/admin/fleet/positions">Locate</Link></div>)}
        {mapUnavailable&&<p className="hercules-role-empty">Tracking alerts unavailable.</p>}
        {focus==='fleet'&&<Link className="hercules-role-link p-4 block" href="/admin/fleet/compliance">Review document alerts</Link>}
      </Panel>
    </div>
    <Panel title="Operational registers" description="XDrive allocation, resources and supporting workflows">
      <div className="hercules-role-links">{[['Diary','/admin/diary'],['Jobs','/admin/jobs'],['Assignments','/admin/fleet/assignments'],['Active jobs','/admin/fleet/active-jobs'],['Vehicles','/admin/vehicles'],['Drivers','/admin/drivers'],['Live positions','/admin/fleet/positions'],['Incidents','/admin/incidents'],...(focus==='fleet'?[['Maintenance','/admin/fleet/maintenance'],['Compliance','/admin/fleet/compliance'],['Availability','/admin/fleet/availability'],['Return journeys','/admin/fleet/returns'],['Fleet resources','/admin/fleet/resources'],['Freight Vision','/admin/freight-vision'],['Messages','/admin/messages'],['Event Log','/admin/event-log']]:[])].filter(([,href])=>permitted(href)).map(([label,href])=><Link className="hercules-role-action" key={href} href={href}>{label}</Link>)}</div>
    </Panel>
    <JobSheet job={selectedJob} close={()=>setSelected(null)}/>
  </PageContainer>;
}

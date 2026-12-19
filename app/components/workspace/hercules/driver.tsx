'use client';

// Original Hercules driver.tsx structure, bound to the existing driver
// assignment, acceptance and transition handlers rather than demo commands.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { BellRing, CheckCircle2, Clock, MapPin, Truck } from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import { StatusBadge } from '../WorkspaceUI';
import type { WorkspaceJob } from '../useCompanyWorkspaceData';
import { normalizedJobStatus, workspaceJobOperationalLabel, classifyWorkspaceJobStage } from '../../../../lib/jobs/workspaceJobStage';
import { when } from '../AdminDashboardShared';
import './role-dashboards.css';

const jobHref=(job:WorkspaceJob)=>'/driver/jobs/'+encodeURIComponent(job.id);
const route=(job:WorkspaceJob)=>(job.pickup_postcode||job.pickup_location||'Collection not set')+' → '+(job.delivery_postcode||job.delivery_location||'Delivery not set');

export default function DriverDashboard({jobs,current,currentAction,readiness,alerts,additional,metricUnavailable,refresh,loading}:{
  jobs:WorkspaceJob[];current:WorkspaceJob|null;currentAction:ReactNode;readiness:ReactNode;alerts?:ReactNode;additional?:ReactNode;
  metricUnavailable:boolean;refresh:()=>void;loading:boolean;
}){
 const offers=jobs.filter(job=>normalizedJobStatus(job)==='allocated');
 const upcoming=jobs.filter(job=>normalizedJobStatus(job)==='accepted');
 const completed=jobs.filter(job=>classifyWorkspaceJobStage(job)==='completed');
 const schedule=jobs.filter(job=>!['completed','cancelled','expired','disputed'].includes(classifyWorkspaceJobStage(job))).sort((a,b)=>String(a.pickup_datetime??'').localeCompare(String(b.pickup_datetime??'')));
 const due=completed.filter(job=>job.pod_required===true&&job.pod_generated===false);
 const metric=(value:number)=>metricUnavailable?null:value;
 const jobList=(records:WorkspaceJob[],empty:string)=>records.length?<ul className="hercules-role-list">{records.slice(0,6).map(job=><li key={job.id} className="hercules-role-row"><Link className="hercules-role-row-button" href={jobHref(job)}><strong>{route(job)}</strong><small>{job.booking_reference??job.customer_reference??job.id} · {when(job.pickup_datetime)}</small></Link><StatusBadge value={workspaceJobOperationalLabel(job)}/></li>)}</ul>:<p className="hercules-role-empty">{metricUnavailable?'Assignment data incomplete or unavailable.':empty}</p>;
 return <PageContainer className="hercules-role-dashboard">
   <PageHeader eyebrow="Company Driver workspace" title="Driver Dashboard" description="Your assigned jobs, next stop and proof of delivery." actions={<button className="hercules-role-action" type="button" onClick={refresh} disabled={loading}>Refresh</button>}/>
   {alerts}
   <div className="hercules-role-kpis hercules-driver-kpis">
     <KpiCard label="New assignments" value={metric(offers.length)} icon={<BellRing size={16}/>} tone="accent" to="/driver/jobs"/>
     <KpiCard label="Upcoming" value={metric(upcoming.length)} icon={<Clock size={16}/>} to="/driver/history"/>
     <KpiCard label="Completed" value={metric(completed.length)} icon={<CheckCircle2 size={16}/>} tone="success" to="/driver/jobs"/>
     <KpiCard label="Hours today" value={null} icon={<Truck size={16}/>} tone="info" hint="Verified driving hours unavailable"/>
   </div>
   <Panel title="Current job" description={current?(current.booking_reference??current.id)+' · '+(current.vehicle_type??'Vehicle not set'):'Nothing in progress'} bodyClassName="p-4">
     {current?<div className="space-y-4"><div className="flex items-start gap-3"><MapPin className="mt-1 size-5 shrink-0 text-[#F5A300]"/><div className="min-w-0"><p className="text-xs text-muted-foreground">Recorded route and times</p><p className="text-lg font-semibold">{route(current)}</p><p className="text-sm text-muted-foreground">Collection {when(current.pickup_datetime)} · Delivery {when(current.delivery_datetime)}</p><StatusBadge value={workspaceJobOperationalLabel(current)}/></div></div>{currentAction}<Link className="hercules-role-link" href={jobHref(current)}>Job details, collection evidence and POD</Link></div>:<p className="hercules-role-empty">{metricUnavailable?'Assignment data incomplete or unavailable.':'No job in progress. Accept an assignment to start.'}</p>}
   </Panel>
   {due.length>0?<Panel title="Proof of delivery outstanding" description="Completed work with an explicitly required, missing POD">{jobList(due,'No outstanding POD.')}</Panel>:null}
   <div className="hercules-shipper-grid">
     <Panel title="New assignments" description="Accept or decline from the authorised job record. Contact dispatch for cancellations.">{jobList(offers,'No new assignments.')}</Panel>
     <Panel title="My schedule" description="All assigned work" actions={<Link href="/driver/history" className="hercules-role-link">Diary</Link>}>{jobList(schedule,'Nothing scheduled.')}</Panel>
   </div>
   <Panel title="Driver readiness" description="Availability, vehicle and evidence">{readiness}</Panel>
   <Panel title="GPS tracking" description="Current device and tracking access"><div className="hercules-role-links"><Link className="hercules-role-action" href="/driver/availability">Availability and current position</Link><Link className="hercules-role-action" href="/driver/jobs">My job tracking</Link></div></Panel>
   {additional}
 </PageContainer>;
}

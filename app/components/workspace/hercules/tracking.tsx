'use client';
import { CircleDot, Clock, MapPin, PackageCheck, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import { StatusBadge } from '../WorkspaceUI';
import { workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { trackingMetrics, trackingStageIndex, trackingStages, type TrackingRow } from './tracking-model';
import './role-dashboards.css';
import './tracking.css';
const icons=[CircleDot,Truck,PackageCheck,MapPin,CircleDot,PackageCheck];
const dateLabel=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'}):'Not supplied';
export default function HerculesTracking({rows,allRows,available,loading,error,search,onSearch,controls,onRefresh,selected,onOpen,renderDetails,children,description,meta,actionLabel,actionHref}:{
  rows:TrackingRow[]; allRows:TrackingRow[]; available:boolean; loading:boolean; error?:string; search:string; onSearch:(value:string)=>void;
  controls?:ReactNode; onRefresh:()=>void; selected:string|null; onOpen:(id:string)=>void; renderDetails?:(id:string)=>ReactNode; children?:ReactNode; description?:ReactNode; meta?:ReactNode; actionLabel?:string; actionHref?:(id:string)=>string;
}) {
  const metrics=trackingMetrics(allRows,available);
  const needle=search.trim().toLowerCase();
  const visible=rows.filter(({job,vehicle})=>!needle||[job.id,'XDL-'+job.id.slice(0,8),job.booking_reference,job.customer_reference,job.client_name,job.pickup_location,job.delivery_location,job.pickup_postcode,job.delivery_postcode,vehicle].some(v=>v?.toLowerCase().includes(needle))).sort((a,b)=>Number(b.delayed)-Number(a.delayed)||String(a.etaAt??a.job.delivery_datetime??'').localeCompare(String(b.etaAt??b.job.delivery_datetime??'')));
  return <PageContainer className="hercules-role-dashboard hercules-tracking">
    <PageHeader eyebrow="Operations" title="Collection and Delivery Tracking" description={description??"Milestone tracking for consignments from dispatch to signed delivery. ETA is shown only from authorised tracking evidence."} meta={meta} actions={<button type="button" className="hercules-role-action" disabled={loading} onClick={onRefresh}>{loading?'Refreshing…':'Refresh'}</button>}/>
    {error&&<p className="hercules-tracking-error" role="alert">{error}</p>}
    <div className="hercules-role-kpis hercules-driver-kpis">
      <KpiCard label="Awaiting collection" value={metrics.awaiting} icon={<Truck size={16}/>} tone="info"/>
      <KpiCard label="On the road" value={metrics.road} icon={<MapPin size={16}/>}/>
      <KpiCard label="Running late" value={metrics.late} icon={<Clock size={16}/>} tone="danger" hint="Recorded delivery target passed"/>
      <KpiCard label="Avg delay" value={metrics.delay} icon={<Clock size={16}/>} tone="warning" hint="Delayed jobs with fresh ETA only"/>
    </div>
    <Panel>
      <div className="hercules-tracking-toolbar">{controls}<input type="search" value={search} onChange={e=>onSearch(e.target.value)} aria-label="Search tracking" placeholder="Job, customer, city…"/><button type="button" className="hercules-role-action" onClick={()=>onSearch('')}>Clear</button></div>
      <ul className="hercules-tracking-list">
        {!visible.length?<li role="status" className="hercules-tracking-empty">{loading?'Loading tracking…':available?'No consignments match.':'Tracking data unavailable.'}</li>:visible.map(row=>{
          const job=row.job,index=trackingStageIndex(job);
          return <li key={job.id}>
            <button type="button" className="hercules-tracking-row" aria-label={(selected===job.id?'Collapse booking ':'Expand booking ')+(job.booking_reference||job.customer_reference||job.id)} aria-expanded={selected===job.id} onClick={()=>onOpen(job.id)}>
              <div><div className="hercules-tracking-reference"><strong>{job.booking_reference||job.customer_reference||'XDL-'+job.id.slice(0,8).toUpperCase()}</strong><StatusBadge value={workspaceJobOperationalLabel(job)}/>{row.trackingState??(row.delayed?<StatusBadge value="Delayed" tone="red"/>:null)}</div><b>{job.pickup_location||job.pickup_postcode||'Collection not supplied'} → {job.delivery_location||job.delivery_postcode||'Delivery not supplied'}</b><small>{[job.client_name,row.vehicle||job.vehicle_type?.replaceAll('_',' ')].filter(Boolean).join(' · ')||'No additional route details recorded'}</small>{index<0&&<small>Commercial award / driver acceptance not recorded</small>}</div>
              <ol className="hercules-tracking-stages" aria-label="Operational milestones">{trackingStages.map((label,i)=>{const Icon=icons[i];return <li key={label} data-done={i<=index} data-current={i===index} data-late={i===index&&row.delayed}><span title={label}><Icon size={14}/></span><small>{label}</small></li>})}</ol>
              <div className="hercules-tracking-eta"><small>{row.etaAt?(row.etaFresh?'ETA':'Last known ETA'):'ETA unavailable'}</small><strong>{row.etaAt?dateLabel(row.etaAt):'—'}</strong><small>Booked: {dateLabel(job.delivery_datetime)}</small>{row.detail&&<small>{row.detail}</small>}</div>
            </button>
            {selected===job.id&&renderDetails&&<div className="hercules-tracking-details">{actionLabel&&actionHref&&<div style={{display:"flex",justifyContent:"flex-end",marginBottom:8}}><a href={actionHref(job.id)} className="hercules-role-action">{actionLabel}</a></div>}{renderDetails(job.id)}</div>}
          </li>;
        })}
      </ul>
    </Panel>
    {children}
  </PageContainer>;
}

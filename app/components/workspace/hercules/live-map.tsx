'use client';

// Original Hercules routes/_app/live-map.tsx split register/map architecture.
// XDrive company-scoped position records replace all simulated GPS and ETAs.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import PageContainer from './page-container';
import PageHeader from './page-header';
import FleetPositionMap from '../../../admin/fleet/FleetPositionMap';
import TableToolbar from './table-toolbar';
import {newestPositions,validGPS,stalePosition,liveMapPoints,companyLiveBookings} from './live-map-model';
import { useCompanyWorkspaceData } from '../useCompanyWorkspaceData';
import { deriveCompanyOperationalOverview, companyJobReference } from '../companyOperationalOverview';
import { normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { StatusBadge } from '../WorkspaceUI';
import { JobSheet } from './company';
import { when, unavailable } from '../AdminDashboardShared';
import './live-map.css';

type Filter='all'|'moving'|'collecting'|'delayed';
export default function HerculesLiveMap(){
 const data=useCompanyWorkspaceData();
 const k=useMemo(()=>deriveCompanyOperationalOverview(data),[data]);
 const [filter,setFilter]=useState<Filter>('all'),[search,setSearch]=useState(''),[selected,setSelected]=useState<string|null>(null),[sheet,setSheet]=useState<string|null>(null),[showDrivers,setShowDrivers]=useState(true);
 const live=companyLiveBookings(data.jobs,data.companyId);
 const overdueIds=new Set(live.filter(j=>Number.isFinite(Date.parse(j.delivery_datetime??''))&&Date.parse(j.delivery_datetime!)<Date.now()).map(j=>j.id));
 const matchesStatus=(j:typeof live[number],f:Filter)=>f==='all'||f==='delayed'&&overdueIds.has(j.id)||f==='moving'&&['loaded','collected','in_transit','on_my_way_to_delivery','on_site_delivery'].includes(normalizedJobStatus(j))||f==='collecting'&&['on_my_way','on_my_way_to_pickup','on_site_pickup'].includes(normalizedJobStatus(j));
 const visible=live.filter(j=>matchesStatus(j,filter)&&[companyJobReference(j),j.pickup_location,j.pickup_postcode,j.delivery_location,j.delivery_postcode,data.drivers.find(d=>d.id===j.assigned_driver_id)?.display_name].some(v=>(v??'').toLowerCase().includes(search.trim().toLowerCase())));
 const gpsReady=!data.loading&&!unavailable(data,['drivers','locations']);
 const freshest=newestPositions(gpsReady?data.locations:[]);
 const points=liveMapPoints(gpsReady?data.drivers:[],gpsReady?data.locations:[],visible,k.availableDrivers,showDrivers);
 const selectedJob=visible.find(j=>j.id===selected)??null;
 const ready=!data.loading&&!!data.companyId&&!unavailable(data,['jobs']);
 const groups:{key:Filter;label:string}[]=[{key:'all',label:'All'},{key:'moving',label:'Moving'},{key:'collecting',label:'Collecting'},{key:'delayed',label:'Delayed'}];
 return <PageContainer className="hercules-live-map"><PageHeader eyebrow="Overview" title="Live Operations Map" description="Vehicles on live jobs, their routes and status. Only recorded GPS positions are displayed; stale and unavailable positions are flagged." actions={<label className="hercules-map-switch"><input type="checkbox" role="switch" checked={showDrivers} onChange={e=>setShowDrivers(e.target.checked)}/>Show available drivers</label>}/>
 <div className="hercules-map-layout">
  <section className="hercules-map-register" aria-label="Live jobs">
   <TableToolbar stacked search={search} onSearch={setSearch} placeholder="Job, city, driver..." value={filter} onChange={value=>{setFilter(value);setSelected(null)}} filters={groups.map(g=>({value:g.key,label:g.label,count:ready?live.filter(j=>matchesStatus(j,g.key)).length:null}))}/>
   <div className="hercules-map-legend"><span>GPS key:</span><span>Live GPS</span><span>Stale position</span><span>No GPS</span></div>
   <div className="hercules-map-rows">{visible.map(j=>{const driver=data.drivers.find(d=>d.id===j.assigned_driver_id),vehicle=data.vehicles.find(v=>v.id===j.vehicle_id),position=driver?freshest.get(driver.id):undefined;
    const valid=validGPS(position)&&position.job_id===j.id;
    const gps=!valid?'No GPS':stalePosition(position!)?'Stale position':'Live GPS';
    return <button key={j.id} type="button" aria-pressed={selected===j.id} onClick={()=>setSelected(j.id)} onDoubleClick={()=>setSheet(j.id)}><div><strong>{vehicle?.reg_plate??companyJobReference(j)}</strong><StatusBadge value={workspaceJobOperationalLabel(j)}/></div><strong>{j.pickup_location??j.pickup_postcode??'Collection not set'} → {j.delivery_location??j.delivery_postcode??'Delivery not set'}</strong><div><small>{driver?.display_name??'Unassigned'} · {j.vehicle_type??'Vehicle not set'}</small><small>{gps}</small></div><small>Delivery target {when(j.delivery_datetime)}</small></button>;})}{!visible.length&&<p>{ready?'No vehicles match this filter.':'Live job data unavailable.'}</p>}</div>
   {selectedJob&&<div className="hercules-map-open"><button onClick={()=>setSheet(selectedJob.id)}>Open job details</button></div>}
   <div className="hercules-map-register-tools"><Link href="/admin/live-availability">Availability</Link><Link href="/admin/freight-vision">Tracking</Link></div>
  </section>
  <section className="hercules-map-canvas" aria-label="Recorded driver positions"><FleetPositionMap points={ready?points:[]} selectedDriverId={selectedJob?.assigned_driver_id??null} height={700} overviewZoom={6} onSelectPoint={point=>{if(point.jobId)setSelected(point.jobId)}}/></section>
 </div>
 <JobSheet job={data.jobs.find(j=>j.id===sheet)??null} data={data} close={()=>setSheet(null)}/>
 </PageContainer>;
}

'use client';

// Direct adaptation of Hercules src/routes/_app/fleet.tsx. The actual fleet
// route retains XDrive's authorized data, operational resource actions and
// drill-down pages. No assumed driving-hour limit or fabricated rating/state.
import { useMemo, useState, type ReactNode } from 'react';
import { Users, UserCheck, Truck, Wrench } from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import StatusBadge from './status-badge';
import type { WorkspaceDataState } from '../useCompanyWorkspaceData';
import { fleetKnown, fleetResourceMetrics } from './fleet-model';
import './role-dashboards.css';
import './fleet.css';

const present = (value?: string | null) => value?.trim() || 'Not supplied';
const human = (value?: string | null) => present(value).replace(/_/g,' ');
const matches = (search: string, ...values: Array<string | null | undefined>) => !search.trim() || values.filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase());

export default function HerculesFleet({ data, onNavigate, onRefresh, children, companyAdmin=false, onOpen, tools }: { data: WorkspaceDataState; onNavigate: (path:string)=>void; onRefresh:()=>void; children?:ReactNode;companyAdmin?:boolean;onOpen?:(kind:'driver'|'vehicle',id:string)=>void;tools?:ReactNode }) {
  const [tab,setTab] = useState<'drivers'|'vehicles'>('drivers');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(1);
  const [descending,setDescending] = useState(false);
  const metrics = fleetResourceMetrics(data);
  const driverById = useMemo(()=>new Map(data.drivers.map(d=>[d.id,d])),[data.drivers]);
  const vehiclesByDriver = useMemo(()=>{const map=new Map<string,typeof data.vehicles>();for(const v of data.vehicles){if(!v.assigned_driver_id)continue;const rows=map.get(v.assigned_driver_id)??[];rows.push(v);map.set(v.assigned_driver_id,rows);}return map;},[data.vehicles]);
  const locationByDriver=useMemo(()=>{const map=new Map<string,typeof data.locations[number]>();for(const loc of data.locations){const old=map.get(loc.driver_id);if(!old||String(loc.recorded_at??loc.updated_at??'')>String(old.recorded_at??old.updated_at??''))map.set(loc.driver_id,loc);}return map;},[data.locations]);
  const name=(id:string|null|undefined)=>id?driverById.get(id)?.display_name??'Assigned driver':'Not assigned';
  const driverRows=data.drivers.filter(d=>matches(search,d.display_name,d.status,d.availability_status,...(vehiclesByDriver.get(d.id)??[]).map(v=>v.reg_plate))).sort((a,b)=> (descending?-1:1)*present(a.display_name).localeCompare(present(b.display_name)));
  const vehicleRows=data.vehicles.filter(v=>matches(search,v.reg_plate,v.type,v.make,v.model,name(v.assigned_driver_id))).sort((a,b)=>(descending?-1:1)*present(a.reg_plate).localeCompare(present(b.reg_plate)));
  const count=tab==='drivers'?driverRows.length:vehicleRows.length;
  const size=20,totalPages=Math.max(1,Math.ceil(count/size)),safePage=Math.min(page,totalPages);
  const start=(safePage-1)*size;
  const action=(label:string,path:string)=><button type="button" className="hercules-fleet-action" onClick={()=>onNavigate(path)}>{label}</button>;
  const select=(mode:'drivers'|'vehicles')=>{setTab(mode);setSearch('');setPage(1);setDescending(false);};
  const mot=(id:string)=>{
    if(!fleetKnown(data,'vehicleDocuments'))return 'Unavailable';
    const dates=data.vehicleDocuments.filter(d=>d.vehicle_id===id&&['mot','mot_certificate'].includes(String(d.doc_type??'').toLowerCase())&&String(d.status??'').toLowerCase()!=='rejected'&&Number.isFinite(Date.parse(d.expiry_date??''))).map(d=>d.expiry_date!).sort();
    return dates.length?new Date(dates[dates.length-1]).toLocaleDateString('en-GB',{timeZone:'Europe/London'}):'Not recorded';
  };
  return <PageContainer className={"hercules-role-dashboard hercules-fleet"+(companyAdmin?" hercules-company-fleet":"")} >
    <PageHeader eyebrow="Resources" title="Fleet and Driver Management" description="Your company's drivers and vehicles, with available operational records and roadworthiness evidence." actions={<>{tools}{action('Allocate jobs','/admin/fleet/assignments')}<button type="button" className="hercules-fleet-action" onClick={onRefresh} disabled={data.loading}>{data.loading?'Refreshing…':'Refresh'}</button></>}/>
    {data.error&&<p role="alert" className="hercules-fleet-message">{data.error}</p>}
    <div className="hercules-role-kpis hercules-driver-kpis" aria-label="Fleet metrics">
      <KpiCard label="Drivers" value={metrics.drivers} icon={<Users size={16}/>} hint={metrics.onJob===null?'Active work unavailable':metrics.onJob+' on jobs'} onSelect={()=>select('drivers')} selected={tab==='drivers'}/>
      <KpiCard label="Utilisation" value={metrics.utilisation===null?null:metrics.utilisation+'%'} icon={<UserCheck size={16}/>} tone="success" hint="Drivers on active company jobs"/>
      <KpiCard label="Active vehicles" value={metrics.activeVehicles} icon={<Truck size={16}/>} tone="info" hint={metrics.vehicles===null?'Vehicle register unavailable':metrics.vehicles+' recorded; active state not supplied'} onSelect={()=>select('vehicles')} selected={tab==='vehicles'}/>
      <KpiCard label="Off road / MOT due" value={metrics.motDue===null?null:'— / '+metrics.motDue} icon={<Wrench size={16}/>} tone="warning" hint="Recorded MOT due within 30 days; off-road state unavailable" to="/admin/fleet/compliance"/>
    </div>
    <Panel>
      <div className="hercules-fleet-toolbar">
        <div role="tablist" aria-label="Fleet resource type">{(['drivers','vehicles'] as const).map(mode=><button type="button" key={mode} role="tab" aria-selected={tab===mode} onClick={()=>select(mode)}>{mode==='drivers'?'Drivers':'Vehicles'}</button>)}</div>
        <input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={tab==='drivers'?'Name, status, registration…':'Registration, type, make…'} aria-label="Search fleet resources"/>
        {action(tab==='drivers'?'Manage drivers':'Manage vehicles',tab==='drivers'?(companyAdmin?'/admin/drivers?manage=1':'/admin/fleet/drivers'):(companyAdmin?'/admin/vehicles':'/admin/fleet/vehicles'))}
      </div>
      <div className="hercules-fleet-table-wrap"><table className="hercules-fleet-table">
        <thead><tr>{(tab==='drivers'?['Driver','Vehicle','Location','Driving hours','Rating','Jobs (month)','Status','Actions']:['Registration','Type','Payload','Mileage','Driver','MOT due','Status','Actions']).map((label,i)=><th key={label} scope="col" aria-sort={i===0?(descending?'descending':'ascending'):undefined}>{i===0?<button type="button" onClick={()=>{setDescending(v=>!v);setPage(1)}}>{label} {descending?'↓':'↑'}</button>:label}</th>)}</tr></thead>
        <tbody>{data.loading?<tr><td colSpan={8} role="status">Loading fleet resources…</td></tr>:!count?<tr><td colSpan={8} role="status">{fleetKnown(data,tab)?'No resources match the current view.':'Resource data unavailable.'}</td></tr>:tab==='drivers'?driverRows.slice(start,start+size).map(d=>{const vehicles=vehiclesByDriver.get(d.id)??[],loc=locationByDriver.get(d.id);return <tr key={d.id}>
          <td><div className="hercules-fleet-person"><span className="hercules-fleet-avatar" aria-hidden="true">{present(d.display_name).split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}</span><span><strong>{present(d.display_name)}</strong><small>{human(d.status)}</small></span></div></td>
          <td>{vehicles.length?vehicles.map(v=> <span key={v.id} className="hercules-fleet-stack"><strong>{present(v.reg_plate)}</strong><small>{human(v.type)}</small></span>):'Not assigned'}</td>
          <td>{loc&&Number.isFinite(loc.lat)&&Number.isFinite(loc.lng)?<span>{loc.lat.toFixed(4)}, {loc.lng.toFixed(4)}<small>{loc.recorded_at?new Date(loc.recorded_at).toLocaleString('en-GB',{timeZone:'Europe/London'}):'Time not recorded'}</small></span>:'No position recorded'}</td>
          <td>Unavailable</td><td>Unavailable</td><td>{metrics.jobsKnown?metrics.jobsByDriver.get(d.id)?.size??0:'Unavailable'}</td>
          <td><StatusBadge tone={metrics.onJob!==null&&metrics.onJobIds.has(d.id)?'info':'neutral'}>{metrics.onJob!==null&&metrics.onJobIds.has(d.id)?'On job':human(d.availability_status??d.status)}</StatusBadge></td>
          <td><div className="hercules-fleet-actions">{onOpen?<button className="hercules-fleet-action" onClick={()=>onOpen('driver',d.id)}>View profile</button>:action('Driver','/admin/fleet/drivers')}{action('Track','/admin/fleet/positions')}</div></td></tr>}):vehicleRows.slice(start,start+size).map(v=><tr key={v.id}>
          <td><span className="hercules-fleet-registration">{present(v.reg_plate)}</span></td><td><strong>{human(v.type)}</strong><small>{[v.make,v.model].filter(Boolean).join(' ')||'Not supplied'}</small></td>
          <td>{typeof v.payload_kg==='number'&&Number.isFinite(v.payload_kg)?v.payload_kg.toLocaleString('en-GB')+' kg':'Not supplied'}</td><td>Unavailable</td><td>{name(v.assigned_driver_id)}</td><td>{mot(v.id)}</td><td>{v.assigned_driver_id?'Assigned':'Not assigned'}<small>Road status unavailable</small></td><td>{onOpen?<><button className="hercules-fleet-action" onClick={()=>onOpen('vehicle',v.id)}>View details</button>{action('Edit','/admin/vehicles?edit='+encodeURIComponent(v.id))}</>:action('Vehicle','/admin/fleet/vehicles')}</td></tr>)}</tbody>
      </table></div>
      <footer className="hercules-fleet-pagination"><span>{count?start+1:0}–{Math.min(start+size,count)} of {count} loaded records</span><button type="button" disabled={safePage===1} onClick={()=>setPage(safePage-1)}>Previous</button><button type="button" disabled={safePage===totalPages} onClick={()=>setPage(safePage+1)}>Next</button></footer>
    </Panel>
    {children}
  </PageContainer>;
}

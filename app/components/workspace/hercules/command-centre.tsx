'use client';

/** Direct structural adaptation of Hercules routes/_app/command-centre.tsx.
 * All records come from the authenticated XDrive workspace. No simulation. */
import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Clock, Gauge, Handshake, PoundSterling, Truck, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import KpiCard from './kpi-card';
import ProgressBar from './progress-bar';
import FleetPositionMap from '../../../admin/fleet/FleetPositionMap';
import {liveMapPoints} from './live-map-model';
import { useCompanyWorkspaceData, type WorkspaceDatasetKey } from '../useCompanyWorkspaceData';
import { companyPipeline, revenueWindow, revenueTrend, insuranceActions } from './company-metrics';
import { useAgreements, useCompanyInsurance, JobSheet } from './company';
import { deriveCompanyOperationalOverview, companyJobReference } from '../companyOperationalOverview';
import { money, unavailable, when } from '../AdminDashboardShared';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { toCanonicalInvoiceDisplayStatus } from '../../../../lib/invoiceStatus';
import { StatusBadge } from '../WorkspaceUI';
import './command-centre.css';

export default function HerculesCommandCentre(){
 const data=useCompanyWorkspaceData(),[selected,setSelected]=useState<string|null>(null);
 const k=useMemo(()=>deriveCompanyOperationalOverview(data),[data]);
 const stages=useMemo(()=>companyPipeline(data.jobs,data.companyId),[data.jobs,data.companyId]);
 const ready=(keys:WorkspaceDatasetKey[])=>!data.loading&&!!data.companyId&&!unavailable(data,keys)&&keys.every(key=>!data.datasets[key].limitedData);
 const count=(keys:WorkspaceDatasetKey[],value:number)=>ready(keys)?value:null;
 const window=revenueWindow(data.jobs,data.companyId);
 const agreements=useAgreements(data.companyId,ready(['jobs'])&&!window.undated?window.jobs.map(j=>j.id).sort():null,data.jobs);
 const trend=ready(['jobs'])?revenueTrend(data.jobs,data.companyId,agreements.data):null;
 const previous=trend?.at(-2),current=trend?.at(-1);
 const delta=previous&&current&&previous.revenue>0?(current.revenue-previous.revenue)/previous.revenue*100:undefined;
 const companyInsurance=useCompanyInsurance(data.companyId,data.jobs);
 const compliance=ready(['vehicles','vehicleDocuments'])?insuranceActions(data.companyId,data.vehicles,data.vehicleDocuments,companyInsurance):null;
 const overdue=k.receivables.filter(i=>toCanonicalInvoiceDisplayStatus(i.status,i.due_date,i.payment_status)==='Overdue');
 const total=(rows:typeof overdue)=>ready(['invoices'])&&rows.every(i=>typeof i.amount==='number'&&Number.isFinite(i.amount)&&i.currency==='GBP')?money([...new Map(rows.map(i=>[i.id,i])).values()].reduce((n,i)=>n+(i.amount??0),0)):null;
 const liveVehicles=new Set(stages.live.map(j=>j.vehicle_id).filter(Boolean));
 const utilisation=ready(['vehicles','jobs'])&&data.vehicles.length>0&&stages.live.every(j=>!!j.vehicle_id)&&[...liveVehicles].every(id=>data.vehicles.some(v=>v.id===id))?((liveVehicles.size/data.vehicles.length)*100).toFixed(1)+'%':null;
 const points=useMemo(()=>liveMapPoints(data.drivers,data.locations,stages.live,k.availableDrivers,true),[data.drivers,data.locations,stages.live,k.availableDrivers]);
 const pendingQuotes=k.receivedQuotes.length;
 const priority=[...k.overdue.map(j=>({key:'late'+j.id,title:'Overdue delivery',detail:companyJobReference(j),job:j.id})),...stages.waiting.map(j=>({key:'wait'+j.id,title:'Awaiting driver',detail:companyJobReference(j),job:j.id})),...k.pod.map(j=>({key:'pod'+j.id,title:'POD outstanding',detail:companyJobReference(j),job:j.id}))];
 const pipeline=[
  {label:'Open loads',value:count(['jobs'],k.openLoads.length),href:'/admin/jobs?view=my-loads'},
  {label:'Quoted',value:count(['jobs','bids'],k.quotesToReview.length),href:'/admin/exchange'},
  {label:'Awaiting driver',value:count(['jobs'],stages.waiting.length+stages.pendingAcceptance.length),href:'/admin/jobs'},
  {label:'Live',value:count(['jobs'],stages.live.length),href:'/admin/freight-vision'},
  {label:'Delivered (14d)',value:null,href:'/admin/pod'},
  {label:'Invoiced',value:count(['invoices'],new Set(data.invoices.filter(i=>i.document_type!=='credit_note'&&i.status!=='draft'&&i.job_id).map(i=>i.job_id)).size),href:'/admin/invoices'},
 ];
 const maximum=Math.max(1,...pipeline.map(p=>p.value??0)),gradient=useId().replace(/:/g,'');
 const todayCollections=k.todayJobs.filter(j=>classifyWorkspaceJobStage(j)!=='completed'&&j.pickup_datetime&&new Date(j.pickup_datetime).toLocaleDateString('en-GB',{timeZone:'Europe/London'})===new Date().toLocaleDateString('en-GB',{timeZone:'Europe/London'})).length;
 const selectedJob=stages.active.find(j=>j.id===selected)??data.jobs.find(j=>j.id===selected)??null;
 return <PageContainer className="hercules-command-centre">
  <PageHeader eyebrow="Executive overview" title="Operations Command Centre" description="Your company's marketplace activity, live jobs, fleet, finance and operational risk." actions={<Link className="hercules-command-primary" href="/admin/fleet/positions">Open live map <ArrowRight size={16}/></Link>}/>
  <div className="hercules-command-kpis">
   <KpiCard label="Live jobs" value={count(['jobs'],stages.live.length)} icon={<Truck size={16}/>} hint={ready(['jobs'])?k.overdue.length+' delayed':undefined} to="/admin/freight-vision"/>
   <KpiCard label="On-time drops" value={null} icon={<Clock size={16}/>} tone="success" hint="Verified completion times unavailable" to="/admin/jobs"/>
   <KpiCard label="Week revenue earned" value={current?money(current.revenue):null} icon={<PoundSterling size={16}/>} tone="info" delta={delta} hint="Completed jobs, net of VAT" to="/admin/finance/reports"/>
   <KpiCard label="Open loads" value={count(['jobs'],k.openLoads.length)} icon={<Handshake size={16}/>} hint={ready(['jobs','bids'])?pendingQuotes+' quotes pending':undefined} to="/admin/jobs?view=my-loads"/>
   <KpiCard label="Fleet utilisation" value={utilisation} icon={<Gauge size={16}/>} tone="warning" hint={ready(['drivers'])?k.availableDrivers.length+' drivers available':undefined} to="/admin/fleet/vehicles"/>
   <KpiCard label="Overdue" value={total(overdue)} icon={<AlertTriangle size={16}/>} tone="danger" hint={ready(['invoices'])?overdue.length+' invoices':undefined} to="/admin/invoices"/>
  </div>
  <div className="hercules-command-grid">
   <Panel className="hercules-command-wide" title="Your fleet right now" description={ready(['jobs','drivers'])?stages.live.length+' live jobs ? '+k.availableDrivers.length+' drivers available':'Operational data unavailable'} actions={<span className="hercules-command-legend">Live GPS ? stale positions flagged</span>}>
    <FleetPositionMap points={ready(['locations','drivers'])?points:[]} selectedDriverId={null} height={380} overviewZoom={6}/>
   </Panel>
   <Panel title="Priority alerts" description={ready(['jobs'])&&compliance?priority.length+compliance.actions.length+' open':'Available operational alerts'} actions={<Link href="/admin/action-centre">View all</Link>}>
    <ul className="hercules-command-list">{priority.slice(0,6).map(a=><li key={a.key}><button onClick={()=>setSelected(a.job)}><strong>{a.title}</strong><small>{a.detail}</small></button></li>)}{(compliance?.actions??[]).slice(0,Math.max(0,6-priority.length)).map(a=><li key={a.key}><Link href={a.href}><strong>Insurance compliance</strong><small>{a.label}</small></Link></li>)}</ul>
    {!priority.length&&!compliance?.actions.length&&<p className="hercules-command-empty">{ready(['jobs'])&&compliance?'No recorded alerts.':'Some alert data is unavailable.'}</p>}
   </Panel>
  </div>
  <div className="hercules-command-grid">
   <Panel className="hercules-command-wide" title="Booked value trend" description="Completed jobs by collection week, last 12 weeks">
    {trend?<div className="hercules-command-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{top:12,right:12,bottom:6,left:6}}><defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0e3fa9" stopOpacity={.2}/><stop offset="100%" stopColor="#0e3fa9" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="week" fontSize={11} tickFormatter={v=>new Date(v+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})}/><YAxis fontSize={11} tickFormatter={v=>'?'+v}/><Tooltip formatter={v=>money(Number(v))}/><Area type="monotone" dataKey="revenue" stroke="#0e3fa9" fill={'url(#'+gradient+')'}/></AreaChart></ResponsiveContainer></div>:<p className="hercules-command-empty">Verified revenue data unavailable.</p>}
   </Panel>
   <Panel title="Job pipeline" description="From posted load to invoice"><div className="hercules-command-pipeline">{pipeline.map(p=><Link key={p.label} href={p.href}><div><span>{p.label}</span><b>{p.value??'Unavailable'}</b></div>{p.value!==null&&<ProgressBar value={p.value/maximum*100}/>}</Link>)}</div></Panel>
  </div>
  <div className="hercules-command-grid">
   <Panel className="hercules-command-wide" title="Live jobs" description="Open a job for timeline, driver and actions" actions={<Link href="/admin/jobs">All jobs</Link>}>
    <div className="hercules-command-table"><table><thead><tr>{['Job','Route','Driver','Delivery target','Status'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{stages.live.slice(0,7).map(j=><tr key={j.id}><td><button onClick={()=>setSelected(j.id)}>{companyJobReference(j)}</button></td><td>{j.pickup_location??j.pickup_postcode} ? {j.delivery_location??j.delivery_postcode}</td><td>{data.drivers.find(d=>d.id===j.assigned_driver_id)?.display_name??'Unassigned'}</td><td>{when(j.delivery_datetime)}</td><td><StatusBadge value={workspaceJobOperationalLabel(j)}/></td></tr>)}</tbody></table></div>{!stages.live.length&&<p className="hercules-command-empty">{ready(['jobs'])?'No live jobs.':'Live jobs unavailable.'}</p>}
   </Panel>
   <Panel title="Today at a glance"><div className="hercules-command-today">{[{label:'Collections due',value:count(['jobs'],todayCollections),Icon:Truck},{label:'Drivers on duty',value:null,Icon:Users},{label:'POD exceptions',value:count(['jobs'],k.pod.length),Icon:AlertTriangle},{label:'Receivables',value:total(k.receivables),Icon:PoundSterling}].map(({label,value,Icon})=><div key={label}><Icon size={16}/><strong>{value??'Unavailable'}</strong><small>{label}</small></div>)}</div></Panel>
  </div>
  <JobSheet job={selectedJob} data={data} close={()=>setSelected(null)}/>
 </PageContainer>;
}

'use client';

// Adapted from original Hercules dashboards/shipper.tsx. The caller owns
// existing XDrive buyer/broker queries, offer decisions and route actions.
import { useState, useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { ClipboardList, FileClock, Handshake, MapPin, PackageCheck, PoundSterling, Truck, TrendingUp } from 'lucide-react';
import KpiCard from './kpi-card';
import Panel from './panel';
import { AlertBanner, StatusBadge } from '../WorkspaceUI';
import type { WorkspaceDataState, WorkspaceJob } from '../useCompanyWorkspaceData';
import { CompanyJobSheetPanel } from '../CompanyJobSheetPanel';
import { metricValue, unavailable, when } from '../AdminDashboardShared';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import './role-dashboards.css';

const route = (job:WorkspaceJob)=>(job.pickup_postcode||job.pickup_location||'Collection not set')+' → '+(job.delivery_postcode||job.delivery_location||'Delivery not set');
const ref = (job:WorkspaceJob)=>job.booking_reference||job.load_reference||job.customer_reference||job.id;
const money = (n:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);

export default function ShipperDashboard({broker,data,quoteJobs,quoteCount,financialValue,financialHint,marginValue,onOpen,additional}:{
  broker:boolean;data:WorkspaceDataState;quoteJobs:WorkspaceJob[];quoteCount:ReactNode;financialValue:ReactNode;financialHint?:string;marginValue?:ReactNode;onOpen:(job:WorkspaceJob)=>void;additional?:ReactNode;
}) {
  const base=broker?'/broker':'/customer';
  const quoteHref=broker?'/broker/bids':'/customer/quotes';
  const trackingHref=broker?'/broker/jobs':'/customer/tracking';
  const podHref=broker?'/broker/pod-review':'/customer/documents';
  const financeHref=broker?'/broker/finance':'/customer/invoices';
  const [id,setId]=useState<string|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const jobs=data.jobs.filter(job=>!!data.companyId&&job.company_id===data.companyId);
  const selected=jobs.find(job=>job.id===id)??null;
  useEffect(()=>{const node=dialog.current;if(!node)return;if(selected&&!node.open)node.showModal();if(!selected&&node.open)node.close();},[selected]);
  const active=jobs.filter(job=>['awarded','allocated','in_progress'].includes(classifyWorkspaceJobStage(job)));
  const pods=jobs.filter(job=>job.pod_generated===true&&Boolean(job.pod_generated_at)).sort((a,b)=>String(b.pod_generated_at).localeCompare(String(a.pod_generated_at))).slice(0,5);
  const myLoads=[...jobs].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,6);
  const visibleQuoteJobs=quoteJobs.filter(job=>jobs.some(j=>j.id===job.id));
  const metric=(keys:Parameters<typeof metricValue>[1],fn:()=>number|string)=>{if(data.loading)return null;if(keys.some(key=>data.datasets[key].limitedData))return "Partial";const result=metricValue(data,keys,fn);return result==='-'?null:result;};
  const incomplete=unavailable(data,['jobs']);
  const missingOr=(empty:string)=>incomplete?'Transport data incomplete or unavailable.':empty;
  return <>
    {data.error&&<AlertBanner tone="danger">{data.error}</AlertBanner>}
    <div className="hercules-role-kpis">
      <KpiCard label="Loads posted" value={metric(['jobs'],()=>jobs.filter(job=>normalizedJobStatus(job)!=='draft').length)} icon={<Handshake size={16}/>} to={base+'/loads'} hint={!data.loading&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData&&data.datasets.jobs.availability==='available'?`${jobs.filter(job=>normalizedJobStatus(job)==='draft').length} drafts`:undefined}/>
      <KpiCard label="Quotes to review" value={quoteCount==='-'?null:quoteCount} icon={<ClipboardList size={16}/>} tone="accent" to={quoteHref}/>
      <KpiCard label="Active shipments" value={metric(['jobs'],()=>active.length)} icon={<Truck size={16}/>} to={trackingHref}/>
      <KpiCard label="Delivered (14d)" value={null} icon={<PackageCheck size={16}/>} tone="success" to={podHref} hint="Exact delivery timestamp not in this projection"/>
      <KpiCard label={broker?'Brokered revenue':'To pay'} value={financialValue==='-'?null:financialValue} icon={broker?<PoundSterling size={16}/>:<FileClock size={16}/>} tone={broker?'info':'warning'} to={financeHref} hint={financialHint}/>
      <KpiCard label={broker?'Gross margin':'On-time drops'} value={broker?(marginValue==='-'?null:marginValue):null} icon={broker?<TrendingUp size={16}/>:<MapPin size={16}/>} tone="success" to={broker?'/broker/margins':undefined} hint={broker?'Issued invoice net margin':'Verified drop timestamps required'}/>
    </div>
    <div className="hercules-shipper-grid">
      <Panel title="Quotes awaiting your decision" description="Compare and award from My loads" actions={<Link className="hercules-role-link" href={quoteHref}>Review quotes</Link>}>
        <ul className="hercules-role-list">{visibleQuoteJobs.slice(0,6).map(job=>{
          const quotes=data.bids.filter(bid=>bid.job_id===job.id&&bid.status==='submitted');
          const values=quotes.filter(bid=>bid.currency?.toUpperCase()==='GBP').map(bid=>bid.bid_price_gbp??bid.amount).filter((value):value is number=>typeof value==='number'&&Number.isFinite(value));
          return <li key={job.id} className="hercules-role-row"><Link className="hercules-role-row-button" href={quoteHref+'?job='+encodeURIComponent(job.id)}><strong>{route(job)}</strong><small>{ref(job)} · {when(job.pickup_datetime)} · {quotes.length} quotes</small></Link><span><strong>{values.length===quotes.length&&values.length?money(Math.min(...values)):'—'}</strong><small>{typeof job.budget_amount==='number'?'Recorded budget '+job.budget_amount:'Budget unavailable'}</small></span></li>;
        })}</ul>
        {!visibleQuoteJobs.length&&<p className="hercules-role-empty">{unavailable(data,['jobs','bids'])?'Quote decision data unavailable.':'No quotes waiting.'}</p>}
      </Panel>
      <Panel title="Active shipments" description="Open a booking for tracking and lifecycle" actions={<Link className="hercules-role-link" href={trackingHref}>Tracking</Link>}>
        <ul className="hercules-role-list">{active.slice(0,6).map(job=><li key={job.id} className="hercules-role-row"><button type="button" className="hercules-role-row-button" onClick={()=>setId(job.id)}><strong>{route(job)}</strong><small>{ref(job)} · {when(job.pickup_datetime)}</small></button><StatusBadge value={workspaceJobOperationalLabel(job)}/></li>)}</ul>
        {!active.length&&<p className="hercules-role-empty">{missingOr('No active shipments.')}</p>}
      </Panel>
    </div>
    <div className="hercules-shipper-grid">
      <Panel title="My loads" description="Latest postings" actions={<Link className="hercules-role-link" href={base+'/loads'}>My loads</Link>}>
        <ul className="hercules-role-list">{myLoads.map(job=><li key={job.id} className="hercules-role-row"><button type="button" className="hercules-role-row-button" onClick={()=>onOpen(job)}><strong>{route(job)}</strong><small>{ref(job)} · {job.vehicle_type??'Vehicle not set'}</small></button><StatusBadge value={workspaceJobOperationalLabel(job)}/></li>)}</ul>
        {!myLoads.length&&<p className="hercules-role-empty">{missingOr('No loads recorded.')}</p>}
      </Panel>
      <Panel title="Recent proof of delivery" actions={<Link className="hercules-role-link" href={podHref}>All POD</Link>}>
        <ul className="hercules-role-list">{pods.map(job=><li key={job.id} className="hercules-role-row"><button type="button" className="hercules-role-row-button" onClick={()=>setId(job.id)}><strong>{ref(job)} · {job.delivery_location??job.delivery_postcode??'Delivery'}</strong><small>{when(job.pod_generated_at)}{job.client_signature_name?' · Signed by '+job.client_signature_name:''}</small></button><StatusBadge value="POD generated" tone="green"/></li>)}</ul>
        {!pods.length&&<p className="hercules-role-empty">{missingOr('No recorded proof of delivery.')}</p>}
      </Panel>
    </div>
    {additional}
    <dialog ref={dialog} aria-label="Job details" className="hercules-role-sheet" onCancel={()=>setId(null)} onClick={e=>{if(e.target===e.currentTarget)setId(null);}}>
      {selected&&<><div className="hercules-role-sheet-head"><div><strong>{ref(selected)}</strong><p>{route(selected)}</p></div><button type="button" onClick={()=>setId(null)}>Close</button></div><div className="p-4"><button type="button" className="hercules-role-action" onClick={()=>onOpen(selected)}>Open full booking</button><CompanyJobSheetPanel jobId={selected.id} mode={broker?'broker':'customer'} key={selected.id}/></div></>}
    </dialog>
  </>;
}

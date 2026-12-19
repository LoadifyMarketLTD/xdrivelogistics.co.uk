'use client';

// The actual XDrive Jobs register uses Hercules routes/_app/jobs.tsx as its
// page hierarchy. Existing XDrive search, filters, guarded actions and detail
// routes are supplied by app/admin/jobs/page.tsx.
import { Fragment, useState } from 'react';
import { CheckCircle2, Truck, UserX, XCircle } from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import { StatusBadge } from '../WorkspaceUI';
import type { JobsOperationalTableProps } from '../JobsOperationalTable';
import { allowedStatusTransitions, isDirectInviteEligible, JOBS_STATUS_FILTER_OPTIONS, resolveJobStatusFilter, type JobRow } from '../../../../lib/jobs/jobOperationalContract';
import { classifyWorkspaceJobStage, normalizedJobStatus } from '../../../../lib/jobs/workspaceJobStage';
import { exceptionStatuses } from '../AdminDashboardShared';
import './role-dashboards.css';
import './jobs.css';

export type HerculesJobGroup='active'|'awaiting'|'live'|'completed'|'exceptions'|'all';
export function matchesHerculesJobGroup(job: Pick<JobRow,'status'|'assignedDriverId'|'awarded_carrier_company_id'>, group:HerculesJobGroup){
 const fact={status:job.status,assigned_driver_id:job.assignedDriverId,awarded_carrier_company_id:job.awarded_carrier_company_id};
 const stage=classifyWorkspaceJobStage(fact);
 const exception=stage==='cancelled'||stage==='disputed'||exceptionStatuses.has(normalizedJobStatus(fact));
 switch(group){
  case 'all':return true;
  case 'awaiting':return !exception&&stage==='awarded';
  case 'live':return !exception&&stage==='in_progress';
  case 'completed':return stage==='completed';
  case 'exceptions':return exception;
  case 'active':return !exception&&['awarded','allocated','in_progress'].includes(stage);
 }
}
const filters:ReadonlyArray<{value:HerculesJobGroup;label:string}>=[{value:'active',label:'Active'},{value:'awaiting',label:'Awaiting driver'},{value:'live',label:'On the road'},{value:'completed',label:'Completed'},{value:'exceptions',label:'Exceptions'},{value:'all',label:'All'}];
export type HerculesJobsProps=JobsOperationalTableProps&{allJobs:JobRow[]|null;group:HerculesJobGroup;myLoadsView?:boolean;onGroupChange:(value:HerculesJobGroup)=>void};
const label=(status:string)=>status==='draft'?'Received':status.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const date=(value:{date:string;time:string})=>[value.date,value.time].filter(Boolean).join(' · ')||'Not set';

export default function HerculesJobs(props:HerculesJobsProps){
 const p=props;
 const [expanded,setExpanded]=useState<Set<string>>(new Set());
 const allExpanded=p.filteredJobs.length>0&&p.filteredJobs.every(job=>expanded.has(job.id));
 const toggle=(id:string)=>setExpanded(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
 const count=(group:HerculesJobGroup)=>p.allJobs===null?null:p.allJobs.filter(job=>matchesHerculesJobGroup(job,group)).length;
 const field=(title:string,value:string,set:(v:string)=>void,type='text')=><label className="hercules-jobs-field"><span>{title}</span><input type={type} aria-label={title} value={value} onChange={e=>{set(e.target.value);p.onPageChange(0);}}/></label>;
 const pageCount=Math.ceil(p.totalFiltered/p.perPage);
 const driver=(job:JobRow)=>p.drivers.find(d=>d.id===job.assignedDriverId)?.displayName??(job.assignedDriverId?'Assigned driver':'Driver not assigned');
 const button=(text:string,action:()=>void,disabled=false)=><button type="button" className="hercules-role-action" disabled={disabled} onClick={action}>{text}</button>;
 return <PageContainer className="hercules-role-dashboard hercules-jobs">
  <PageHeader eyebrow={p.myLoadsView?"Freight exchange":"Operations"} title={p.myLoadsView?"My loads":"My Jobs"} description={p.myLoadsView?"Loads owned by your company, from creation through completion.":"Every booking from award to delivery. Award and driver assignment are separate steps: open a job to assign, progress, capture POD or invoice."} actions={p.canCreateJob!==false?<button type="button" className="hercules-role-action hercules-jobs-primary" onClick={p.onNewJob} disabled={p.newJobDisabled} aria-label="Create new job">+ New Job</button>:null}/>
  {p.hasSupabaseSession===false&&<div role="status" className="hercules-jobs-message">Local session — changes will not sync until you sign in.</div>}
  {p.companyError&&<div role="alert" className="hercules-jobs-message">{p.companyError} {p.onRetryCompany&&button('Retry',p.onRetryCompany)}</div>}
  {p.dbError&&<div role="alert" className="hercules-jobs-message">{p.dbError} {p.onDismissDbError&&button('Dismiss error',p.onDismissDbError)}</div>}
  {p.flowMessage&&<div role="status" className="hercules-jobs-message">{p.flowMessage}</div>}
  <div className="hercules-role-kpis hercules-driver-kpis">
   <KpiCard label="Awaiting driver" value={count('awaiting')} icon={<UserX size={16}/>} tone="accent" onSelect={()=>p.onGroupChange('awaiting')} selected={p.group==='awaiting'}/>
   <KpiCard label="On the road" value={count('live')} icon={<Truck size={16}/>} onSelect={()=>p.onGroupChange('live')} selected={p.group==='live'}/>
   <KpiCard label="Completed" value={count('completed')} icon={<CheckCircle2 size={16}/>} tone="success" onSelect={()=>p.onGroupChange('completed')} selected={p.group==='completed'}/>
   <KpiCard label="Failed, partial or cancelled" value={count('exceptions')} icon={<XCircle size={16}/>} tone="danger" onSelect={()=>p.onGroupChange('exceptions')} selected={p.group==='exceptions'}/>
  </div>
  <Panel>
    <div className="hercules-jobs-toolbar">
     <div className="hercules-jobs-tabs" role="tablist" aria-label="Job lifecycle filter">{filters.map(f=><button key={f.value} type="button" role="tab" aria-selected={p.group===f.value} onClick={()=>p.onGroupChange(f.value)}>{f.label} {count(f.value)!==null&&<span>{count(f.value)}</span>}</button>)}</div>
     <div className="hercules-jobs-filters" role="search" aria-label="Filter jobs">
      {field('Search jobs',p.searchTerm,p.onSearchTermChange,'search')}
      <label className="hercules-jobs-field"><span>Status</span><select aria-label="Filter by status" value={p.statusFilter} onChange={e=>{p.onStatusFilterChange(resolveJobStatusFilter(e.target.value));p.onPageChange(0);}}>{JOBS_STATUS_FILTER_OPTIONS.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}</select></label>
      {field('Filter by pickup location',p.pickupFilter,p.onPickupFilterChange)}
      {field('Filter by delivery location',p.deliveryFilter,p.onDeliveryFilterChange)}
      {field('Filter by date',p.dateFilter,p.onDateFilterChange,'date')}
      {field('Filter by customer',p.customerFilter,p.onCustomerFilterChange)}
      {p.drivers.length>0&&<label className="hercules-jobs-field"><span>Driver</span><select aria-label="Filter by assigned driver" value={p.driverFilter} onChange={e=>{p.onDriverFilterChange(e.target.value);p.onPageChange(0);}}><option value="">All drivers</option>{p.drivers.map(d=><option key={d.id} value={d.id}>{d.displayName}</option>)}</select></label>}
      <span aria-live="polite">{p.totalFiltered} results</span>
      <button type="button" className="hercules-role-action" disabled={!p.filteredJobs.length} aria-expanded={allExpanded} onClick={()=>setExpanded(old=>{const next=new Set(old);p.filteredJobs.forEach(job=>allExpanded?next.delete(job.id):next.add(job.id));return next;})}>{allExpanded?'Collapse all':'Expand all'}</button>
     </div>
    </div>
    <div className="hercules-jobs-table-scroll">
     <table className="hercules-jobs-table"><caption className="sr-only">Jobs list</caption><thead><tr>{['Job','Customer','Route','Carrier / driver','Collection','Delivery','Vehicle / distance','Status','Actions'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
     <tbody>{p.filteredJobs.map(job=>{
       const isExpanded=expanded.has(job.id);const manage=p.canManageJob?.(job)??true;
       return <Fragment key={job.id}><tr>
        <td data-label="Job"><button className="hercules-role-link" type="button" onClick={()=>p.onViewJob(job.id)}>{job.jobRef}</button><small>{job.createdAt?.slice(0,10)}</small></td>
        <td data-label="Customer"><strong>{job.client.name||'Not set'}</strong>{job.clientPhone&&<small>{job.clientPhone}</small>}</td>
        <td data-label="Route"><strong>{job.pickup.location||'Not set'} {job.pickup.postcode}</strong><small>→ {job.delivery.location||'Not set'} {job.delivery.postcode}</small></td>
        <td data-label="Carrier / driver"><strong>{driver(job)}</strong>{job.awarded_carrier_company_id&&<small>Carrier awarded</small>}</td>
        <td data-label="Collection">{date(job.pickup)}</td><td data-label="Delivery">{date(job.delivery)}</td>
        <td data-label="Vehicle / distance">{job.vehicleType||'Not set'}<small>{job.distanceMiles}{job.cargo?.type?' · '+job.cargo.type:''}</small></td>
        <td data-label="Status"><StatusBadge value={label(job.status)}/>{job.exchange_visibility&&job.exchange_visibility!=='private'&&<small>{job.exchange_visibility}</small>}</td>
        <td data-label="Actions"><div className="hercules-jobs-actions">
         <button type="button" className="hercules-role-action" onClick={()=>toggle(job.id)} aria-label={(isExpanded?'Collapse':'Expand')+' details for job '+job.jobRef} aria-expanded={isExpanded}>{isExpanded?'Less':'Details'}</button>
         {button('View',()=>p.onViewJob(job.id))}
         {p.onEditJob&&(p.canEditJob?.(job)??true)&&button('Edit Job',()=>p.onEditJob?.(job.id))}
         {manage&&job.status==='draft'&&button('Post',()=>p.onPostJob(job.id))}
         {manage&&job.status!=='draft'&&allowedStatusTransitions(job.status).length>0&&<select defaultValue="" aria-label={'Update status for job '+job.jobRef} onChange={e=>{const next=e.target.value;if(next)p.onStatusChange(job.id,next);e.target.value='';}}><option value="" disabled>Update status</option>{allowedStatusTransitions(job.status).map(s=><option key={s} value={s}>{label(s)}</option>)}</select>}
         {manage&&isDirectInviteEligible(job)&&button('Invite',()=>p.onDirectInvite(job))}
        </div></td>
       </tr>{isExpanded&&<tr className="hercules-jobs-detail"><td colSpan={9}><div className="hercules-jobs-detail-grid">{[['Driver',driver(job)],['Client email',job.clientEmail],['Client phone',job.clientPhone],['Payment terms',job.paymentTerms],['Awarded carrier',job.awarded_carrier_company_id?.slice(0,13)],['Visibility',job.exchange_visibility],['Cargo notes',job.cargo?.notes],['Load details',job.loadDetailSummary?.map(v=>v.label+': '+v.value).join(' · ')]].filter(([,value])=>Boolean(value)).map(([key,value])=><div key={key}><small>{key}</small><strong>{value}</strong></div>)}</div></td></tr>}</Fragment>;
     })}</tbody></table>
     {!p.filteredJobs.length&&<p className="hercules-role-empty">{p.allJobs===null?'Jobs data unavailable or incomplete.':'No jobs match the current filters.'}</p>}
    </div>
    {pageCount>1&&<nav className="hercules-role-links" aria-label="Pagination">{button('First page',()=>p.onPageChange(0),p.page===0)}{button('Previous page',()=>p.onPageChange(Math.max(0,p.page-1)),p.page===0)}<span>{p.page+1} / {pageCount}</span>{button('Next page',()=>p.onPageChange(Math.min(pageCount-1,p.page+1)),p.page>=pageCount-1)}{button('Last page',()=>p.onPageChange(pageCount-1),p.page>=pageCount-1)}</nav>}
  </Panel>
 </PageContainer>;
}

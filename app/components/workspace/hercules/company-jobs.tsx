'use client';
// Direct Company Admin replacement: Hercules routes/_app/jobs.tsx, TableToolbar,
// DataTable and JobSheet composition. XDrive supplies the existing guarded handlers.
import {useEffect,useMemo,useRef,useState} from 'react';
import {X,SlidersHorizontal} from 'lucide-react';
import {StatusBadge} from '../WorkspaceUI';
import {type HerculesJobsProps} from './jobs';
import {jobNetValue} from './company-jobs-model';
import {useAgreements} from './company';
import {allowedStatusTransitions,isDirectInviteEligible,JOBS_STATUS_FILTER_OPTIONS,resolveJobStatusFilter,type JobRow} from '../../../../lib/jobs/jobOperationalContract';
import './company-jobs.css';
import './original/hercules-source-scoped.css';
import OriginalJobs from './original/routes/_app/jobs';
const title=(s:string)=>s==='draft'?'Received':s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const dt=(p:JobRow['pickup'])=>[p.date,p.time].filter(Boolean).join(' · ')||'Not set';
export default function HerculesCompanyJobs(p:HerculesJobsProps&{allFilteredJobs:JobRow[];companyId:string|null}){
 const [advanced,setAdvanced]=useState(false),[opened,setOpened]=useState<string|null>(null),[expanded,setExpanded]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const ids=useMemo(()=>p.allFilteredJobs.map(j=>j.id).sort(),[p.allFilteredJobs]);
 const agreement=useAgreements(p.companyId,ids,p.allFilteredJobs);
 const value=(j:JobRow)=>jobNetValue(j.id,p.companyId,agreement.data);
 const job=p.allFilteredJobs.find(j=>j.id===opened)??null;
 const driver=(j:JobRow)=>p.drivers.find(d=>d.id===j.assignedDriverId)?.displayName??(j.assignedDriverId?'Assigned driver':'Driver not assigned');
 const button=(label:string,fn:()=>void,disabled=false)=><button type="button" className="hcj-secondary" onClick={fn} disabled={disabled}>{label}</button>;
 const field=(label:string,value:string,set:(v:string)=>void,type='text')=><label>{label}<input type={type} value={value} onChange={e=>{set(e.target.value);p.onPageChange(0)}}/></label>;
 const details=(j:JobRow)=>[['Collection',dt(j.pickup)],['Delivery',dt(j.delivery)],['Driver',driver(j)],['Vehicle / distance',[j.vehicleType,j.distanceMiles].filter(Boolean).join(' · ')],['Client email',j.clientEmail],['Client phone',j.clientPhone],['Payment terms',j.paymentTerms],['Visibility',j.exchange_visibility],['Cargo notes',j.cargo?.notes],['Load details',j.loadDetailSummary?.map(v=>v.label+': '+v.value).join(' · ')]].filter(([,v])=>Boolean(v));
 useEffect(()=>{const node=dialog.current;if(!node)return;if(job&&!node.open)node.showModal();if(!job&&node.open)node.close()},[job]);
 const close=()=>setOpened(null);
 const manage=job?!!p.canManageJob?.(job):false;
 return <div className="hercules-original-surface">
 <OriginalJobs {...p} allFilteredJobs={p.allFilteredJobs} value={value} onOpen={setOpened} expanded={expanded} details={j=><dl>{details(j).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>} controls={<button className="hcj-filter-toggle" type="button" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={15}/> Filters</button>} advancedControls={advanced&&<div className="hcj-advanced"><label>Status<select value={p.statusFilter} onChange={e=>p.onStatusFilterChange(resolveJobStatusFilter(e.target.value))}>{JOBS_STATUS_FILTER_OPTIONS.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}</select></label>{field('Pickup location',p.pickupFilter,p.onPickupFilterChange)}{field('Delivery location',p.deliveryFilter,p.onDeliveryFilterChange)}{field('Date',p.dateFilter,p.onDateFilterChange,'date')}{field('Customer',p.customerFilter,p.onCustomerFilterChange)}<label>Driver<select value={p.driverFilter} onChange={e=>p.onDriverFilterChange(e.target.value)}><option value="">All drivers</option>{p.drivers.map(d=><option key={d.id} value={d.id}>{d.displayName}</option>)}</select></label>{button(expanded?'Collapse all':'Expand all',()=>setExpanded(v=>!v),!p.allFilteredJobs.length)}</div>}/>
 <dialog ref={dialog} className="hcj-sheet" aria-label="Job details" onCancel={close} onClose={close}>{job&&<><header><div><p>Job details</p><h2>{job.jobRef}</h2><StatusBadge value={title(job.status)}/></div><button type="button" aria-label="Close job details" onClick={close}><X size={20}/></button></header><div className="hcj-sheet-body"><h3>{job.pickup.location||'Collection not set'} → {job.delivery.location||'Delivery not set'}</h3><dl>{details(job).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><div className="hcj-sheet-actions">{button('Open full job details',()=>{close();p.onViewJob(job.id)})}{p.onEditJob&&p.canEditJob?.(job)&&button('Edit Job',()=>{close();p.onEditJob?.(job.id)})}{manage&&job.status==='draft'&&button('Post',()=>{close();p.onPostJob(job.id)})}{manage&&job.status!=='draft'&&allowedStatusTransitions(job.status).length>0&&<label>Update status<select aria-label={'Update status for job '+job.jobRef} defaultValue="" onChange={e=>{const next=e.target.value;if(next){close();p.onStatusChange(job.id,next)}}}><option value="" disabled>Choose status</option>{allowedStatusTransitions(job.status).map(s=><option value={s} key={s}>{title(s)}</option>)}</select></label>}{manage&&isDirectInviteEligible(job)&&button('Invite',()=>{close();p.onDirectInvite(job)})}</div></div></>}</dialog>
 </div>;
}

'use client';
// Direct Company Admin replacement: Hercules routes/_app/jobs.tsx, TableToolbar,
// DataTable and JobSheet composition. XDrive supplies the existing guarded handlers.
import {useMemo,useState} from 'react';
import {SlidersHorizontal} from 'lucide-react';
import {Button} from './original/components/ui/button';
import {Input} from './original/components/ui/input';
import {NativeSelect} from './original/components/ui/native-select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from './original/components/ui/dialog';
import {type HerculesJobsProps} from './jobs';
import {jobNetValue} from './company-jobs-model';
import {useAgreements} from './company';
import {allowedStatusTransitions,isDirectInviteEligible,JOBS_STATUS_FILTER_OPTIONS,resolveJobStatusFilter,type JobRow} from '../../../../lib/jobs/jobOperationalContract';

import './original/hercules-source-scoped.css';
import OriginalJobs from './original/routes/_app/jobs';
const title=(s:string)=>s==='draft'?'Received':s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const dt=(p:JobRow['pickup'])=>[p.date,p.time].filter(Boolean).join(' · ')||'Not set';
export default function HerculesCompanyJobs(p:HerculesJobsProps&{allFilteredJobs:JobRow[];companyId:string|null}){
 const [advanced,setAdvanced]=useState(false),[opened,setOpened]=useState<string|null>(null),[expanded,setExpanded]=useState(false);

 const ids=useMemo(()=>p.allFilteredJobs.map(j=>j.id).sort(),[p.allFilteredJobs]);
 const agreement=useAgreements(p.companyId,ids,p.allFilteredJobs);
 const value=(j:JobRow)=>jobNetValue(j.id,p.companyId,agreement.data);
 const job=p.allFilteredJobs.find(j=>j.id===opened)??null;
 const driver=(j:JobRow)=>p.drivers.find(d=>d.id===j.assignedDriverId)?.displayName??(j.assignedDriverId?'Assigned driver':'Driver not assigned');
 const button=(label:string,fn:()=>void,disabled=false)=><Button type="button" variant="secondary" onClick={fn} disabled={disabled}>{label}</Button>;
 const field=(label:string,value:string,set:(v:string)=>void,type='text')=><label className="grid min-w-0 gap-1 text-sm">{label}<Input type={type} value={value} onChange={e=>{set(e.target.value);p.onPageChange(0)}}/></label>;
 const details=(j:JobRow)=>[['Collection',dt(j.pickup)],['Delivery',dt(j.delivery)],['Customer',j.client.name],['Driver',driver(j)],['Awarded carrier',j.awarded_carrier_company_id],['Cargo',j.cargo?.type],['Vehicle / distance',[j.vehicleType,j.distanceMiles].filter(Boolean).join(' · ')],['Client email',j.clientEmail],['Client phone',j.clientPhone],['Payment terms',j.paymentTerms],['Visibility',j.exchange_visibility],['Cargo notes',j.cargo?.notes],['Load details',j.loadDetailSummary?.map(v=>v.label+': '+v.value).join(' · ')]].filter(([,v])=>Boolean(v));

 const close=()=>setOpened(null);
 const manage=job?!!p.canManageJob?.(job):false;
 return <div className="hercules-original-surface">
 <OriginalJobs {...p} allFilteredJobs={p.allFilteredJobs} value={value} onOpen={setOpened} expanded={expanded} details={j=><dl className="grid gap-3 p-4 sm:grid-cols-2">{details(j).map(([k,v])=><div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-sm">{v}</dd></div>)}</dl>} controls={<Button variant="secondary" type="button" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={15}/> Filters</Button>} advancedControls={advanced&&<div className="grid gap-3 border-b p-4 sm:grid-cols-2 xl:grid-cols-3"><label>Status<NativeSelect value={p.statusFilter} onChange={e=>p.onStatusFilterChange(resolveJobStatusFilter(e.target.value))}>{JOBS_STATUS_FILTER_OPTIONS.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}</NativeSelect></label>{field('Pickup location',p.pickupFilter,p.onPickupFilterChange)}{field('Delivery location',p.deliveryFilter,p.onDeliveryFilterChange)}{field('Date',p.dateFilter,p.onDateFilterChange,'date')}{field('Customer',p.customerFilter,p.onCustomerFilterChange)}<label>Driver<NativeSelect value={p.driverFilter} onChange={e=>p.onDriverFilterChange(e.target.value)}><option value="">All drivers</option>{p.drivers.map(d=><option key={d.id} value={d.id}>{d.displayName}</option>)}</NativeSelect></label>{button(expanded?'Collapse all':'Expand all',()=>setExpanded(v=>!v),!p.allFilteredJobs.length)}</div>}/>
 <Dialog open={Boolean(job)} onOpenChange={open=>{if(!open)close()}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">{job&&<><DialogHeader><DialogTitle>{job.jobRef}</DialogTitle><DialogDescription>Job details · {title(job.status)}</DialogDescription></DialogHeader><div className="space-y-3"><h3>{job.pickup.location||'Collection not set'} → {job.delivery.location||'Delivery not set'}</h3><dl className="grid gap-3 sm:grid-cols-2">{details(job).map(([k,v])=><div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-sm">{v}</dd></div>)}</dl><DialogFooter>{button('Open full job details',()=>{close();p.onViewJob(job.id)})}{p.onEditJob&&p.canEditJob?.(job)&&button('Edit Job',()=>{close();p.onEditJob?.(job.id)})}{manage&&job.status==='draft'&&button('Post',()=>{close();p.onPostJob(job.id)})}{manage&&job.status!=='draft'&&allowedStatusTransitions(job.status).length>0&&<label>Update status<NativeSelect aria-label={'Update status for job '+job.jobRef} defaultValue="" onChange={e=>{const next=e.target.value;if(next){close();p.onStatusChange(job.id,next)}}}><option value="" disabled>Choose status</option>{allowedStatusTransitions(job.status).map(s=><option value={s} key={s}>{title(s)}</option>)}</NativeSelect></label>}{manage&&isDirectInviteEligible(job)&&button('Invite',()=>{close();p.onDirectInvite(job)})}</DialogFooter></div></>}</DialogContent></Dialog>
 </div>;
}

'use client';
// Direct Company Admin replacement: Hercules routes/_app/jobs.tsx, TableToolbar,
// DataTable and JobSheet composition. XDrive supplies the existing guarded handlers.
import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ChevronsUpDown,CheckCircle2,Truck,UserX,XCircle,X,SlidersHorizontal} from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import TableToolbar from './table-toolbar';
import {StatusBadge} from '../WorkspaceUI';
import {matchesHerculesJobGroup,type HerculesJobsProps,type HerculesJobGroup} from './jobs';
import {jobNetValue,sortCompanyJobs,type JobSort,type JobSortKey} from './company-jobs-model';
import {useAgreements} from './company';
import {allowedStatusTransitions,isDirectInviteEligible,JOBS_STATUS_FILTER_OPTIONS,resolveJobStatusFilter,type JobRow} from '../../../../lib/jobs/jobOperationalContract';
import './company-jobs.css';
const filters:{value:HerculesJobGroup;label:string}[]=[{value:'active',label:'Active'},{value:'awaiting',label:'Awaiting driver'},{value:'live',label:'On the road'},{value:'completed',label:'Completed'},{value:'exceptions',label:'Exceptions'},{value:'all',label:'All'}];
const title=(s:string)=>s==='draft'?'Received':s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const dt=(p:JobRow['pickup'])=>[p.date,p.time].filter(Boolean).join(' · ')||'Not set';
const currency=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
export default function HerculesCompanyJobs(p:HerculesJobsProps&{allFilteredJobs:JobRow[];companyId:string|null}){
 const [sort,setSort]=useState<JobSort>({key:'collection',dir:'asc'}),[advanced,setAdvanced]=useState(false),[opened,setOpened]=useState<string|null>(null),[expanded,setExpanded]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const ids=useMemo(()=>p.allFilteredJobs.map(j=>j.id).sort(),[p.allFilteredJobs]);
 const agreement=useAgreements(p.companyId,ids,p.allFilteredJobs);
 const value=(j:JobRow)=>jobNetValue(j.id,p.companyId,agreement.data);
 const sorted=sortCompanyJobs(p.allFilteredJobs,sort,value),pages=Math.max(1,Math.ceil(sorted.length/p.perPage)),page=Math.min(p.page,pages-1),visible=sorted.slice(page*p.perPage,(page+1)*p.perPage);
 const job=p.allFilteredJobs.find(j=>j.id===opened)??null;
 const driver=(j:JobRow)=>p.drivers.find(d=>d.id===j.assignedDriverId)?.displayName??(j.assignedDriverId?'Assigned driver':'Driver not assigned');
 const count=(group:HerculesJobGroup)=>p.allJobs===null?null:p.allJobs.filter(j=>matchesHerculesJobGroup(j,group)).length;
 const sortBy=(key:JobSortKey)=>{setSort(s=>s?.key!==key?{key,dir:'desc'}:s.dir==='desc'?{key,dir:'asc'}:null);p.onPageChange(0)};
 const column=(key:JobSortKey,label:string,cls='')=><th className={cls} scope="col" aria-sort={sort?.key===key?(sort.dir==='asc'?'ascending':'descending'):'none'}><button type="button" onClick={()=>sortBy(key)}>{label}{sort?.key===key?(sort.dir==='asc'?<ArrowUp size={12}/>:<ArrowDown size={12}/>):<ChevronsUpDown size={12}/>}</button></th>;
 const button=(label:string,fn:()=>void,disabled=false)=><button type="button" className="hcj-secondary" onClick={fn} disabled={disabled}>{label}</button>;
 const field=(label:string,value:string,set:(v:string)=>void,type='text')=><label>{label}<input type={type} value={value} onChange={e=>{set(e.target.value);p.onPageChange(0)}}/></label>;
 const details=(j:JobRow)=>[['Collection',dt(j.pickup)],['Delivery',dt(j.delivery)],['Driver',driver(j)],['Vehicle / distance',[j.vehicleType,j.distanceMiles].filter(Boolean).join(' · ')],['Client email',j.clientEmail],['Client phone',j.clientPhone],['Payment terms',j.paymentTerms],['Visibility',j.exchange_visibility],['Cargo notes',j.cargo?.notes],['Load details',j.loadDetailSummary?.map(v=>v.label+': '+v.value).join(' · ')]].filter(([,v])=>Boolean(v));
 useEffect(()=>{const node=dialog.current;if(!node)return;if(job&&!node.open)node.showModal();if(!job&&node.open)node.close()},[job]);
 const close=()=>setOpened(null);
 const choose=(g:HerculesJobGroup)=>{setOpened(null);p.onGroupChange(g)};
 const manage=job?!!p.canManageJob?.(job):false;
 return <PageContainer className="hcj-page">
 <PageHeader eyebrow={p.myLoadsView?'Freight exchange':'Operations'} title={p.myLoadsView?'My loads':'My Jobs'} description={p.myLoadsView?'Loads owned by your company, from creation through completion.':'Every booking from award to delivery. Award and driver assignment are separate steps: open a job to assign, progress, capture POD or invoice.'} actions={p.canCreateJob!==false?<button className="hcj-primary" type="button" disabled={p.newJobDisabled} onClick={p.onNewJob}>+ New Job</button>:null}/>
 {p.hasSupabaseSession===false&&<p role="status" className="hcj-message">Sign in to access live job records.</p>}
 {p.companyError&&<div role="alert" className="hcj-message">{p.companyError}{p.onRetryCompany&&button('Retry',p.onRetryCompany)}</div>}
 {p.dbError&&<div role="alert" className="hcj-message">{p.dbError}{p.onDismissDbError&&button('Dismiss',p.onDismissDbError)}</div>}
 {p.flowMessage&&<p role="status" className="hcj-message">{p.flowMessage}</p>}
 <div className="hcj-kpis">
 <KpiCard label="Awaiting driver" value={count('awaiting')} icon={<UserX size={14}/>} tone="accent"/>
 <KpiCard label="On the road" value={count('live')} icon={<Truck size={14}/>}/>
 <KpiCard label="Completed" value={count('completed')} icon={<CheckCircle2 size={14}/>} tone="success"/>
 <KpiCard label="Failed, partial or cancelled" value={count('exceptions')} icon={<XCircle size={14}/>} tone="danger"/>
 </div>
 <Panel className="hcj-panel">
 <TableToolbar search={p.searchTerm} onSearch={p.onSearchTermChange} placeholder="Job, customer, carrier, driver..." filters={filters.map(f=>({...f,count:count(f.value)}))} value={p.group} onChange={choose}><button className="hcj-filter-toggle" type="button" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={15}/> Filters</button></TableToolbar>
 {advanced&&<div className="hcj-advanced"><label>Status<select value={p.statusFilter} onChange={e=>p.onStatusFilterChange(resolveJobStatusFilter(e.target.value))}>{JOBS_STATUS_FILTER_OPTIONS.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}</select></label>{field('Pickup location',p.pickupFilter,p.onPickupFilterChange)}{field('Delivery location',p.deliveryFilter,p.onDeliveryFilterChange)}{field('Date',p.dateFilter,p.onDateFilterChange,'date')}{field('Customer',p.customerFilter,p.onCustomerFilterChange)}<label>Driver<select value={p.driverFilter} onChange={e=>p.onDriverFilterChange(e.target.value)}><option value="">All drivers</option>{p.drivers.map(d=><option key={d.id} value={d.id}>{d.displayName}</option>)}</select></label>{button(expanded?'Collapse all':'Expand all',()=>setExpanded(v=>!v),!visible.length)}<span aria-live="polite">{sorted.length} results</span></div>}
 <div className="hcj-table-wrap"><table className="hcj-table"><caption className="sr-only">Jobs list</caption><thead><tr>{column('ref','Job')}{column('customer','Customer','hcj-customer')}<th scope="col">Route</th><th scope="col" className="hcj-carrier">Carrier / driver</th>{column('collection','Collection','hcj-collection')}{column('value','Value','hcj-value')}{column('status','Status')}</tr></thead><tbody>
 {visible.map(j=><Fragment key={j.id}><tr onClick={()=>setOpened(j.id)}><td><button type="button" className="hcj-ref" aria-label={'Open job '+j.jobRef} onClick={e=>{e.stopPropagation();setOpened(j.id)}}>{j.jobRef}</button></td><td className="hcj-customer"><strong>{j.client.name||'Not set'}</strong></td><td><strong>{j.pickup.location||j.pickup.postcode||'Not set'} → {j.delivery.location||j.delivery.postcode||'Not set'}</strong><small>{[j.pickup.postcode,j.delivery.postcode].filter(Boolean).join(' → ')}</small></td><td className="hcj-carrier"><span>{j.awarded_carrier_company_id?'Carrier awarded':'Carrier not recorded'}</span><small>{driver(j)}</small></td><td className="hcj-collection">{dt(j.pickup)}</td><td className="hcj-value" title="Accepted effective carrier agreement, net of VAT">{value(j)===null?<small>Unavailable</small>:currency.format(value(j)!)}</td><td><StatusBadge value={title(j.status)}/></td></tr>{expanded&&<tr className="hcj-expanded"><td colSpan={7}><dl>{details(j).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></td></tr>}</Fragment>)}
 </tbody></table>{!visible.length&&<p className="hcj-empty" role="status">{p.allJobs===null?'Job records unavailable or incomplete.':'No jobs match the current filters.'}</p>}</div>
 {pages>1&&<nav className="hcj-pagination" aria-label="Pagination"><span>{page*p.perPage+1}–{Math.min((page+1)*p.perPage,sorted.length)} of {sorted.length}</span>{button('First',()=>p.onPageChange(0),page===0)}{button('Previous',()=>p.onPageChange(page-1),page===0)}<span>{page+1} / {pages}</span>{button('Next',()=>p.onPageChange(page+1),page>=pages-1)}{button('Last',()=>p.onPageChange(pages-1),page>=pages-1)}</nav>}
 </Panel>
 <dialog ref={dialog} className="hcj-sheet" aria-label="Job details" onCancel={close} onClose={close}>{job&&<><header><div><p>Job details</p><h2>{job.jobRef}</h2><StatusBadge value={title(job.status)}/></div><button type="button" aria-label="Close job details" onClick={close}><X size={20}/></button></header><div className="hcj-sheet-body"><h3>{job.pickup.location||'Collection not set'} → {job.delivery.location||'Delivery not set'}</h3><dl>{details(job).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><div className="hcj-sheet-actions">{button('Open full job details',()=>{close();p.onViewJob(job.id)})}{p.onEditJob&&p.canEditJob?.(job)&&button('Edit Job',()=>{close();p.onEditJob?.(job.id)})}{manage&&job.status==='draft'&&button('Post',()=>{close();p.onPostJob(job.id)})}{manage&&job.status!=='draft'&&allowedStatusTransitions(job.status).length>0&&<label>Update status<select aria-label={'Update status for job '+job.jobRef} defaultValue="" onChange={e=>{const next=e.target.value;if(next){close();p.onStatusChange(job.id,next)}}}><option value="" disabled>Choose status</option>{allowedStatusTransitions(job.status).map(s=><option value={s} key={s}>{title(s)}</option>)}</select></label>}{manage&&isDirectInviteEligible(job)&&button('Invite',()=>{close();p.onDirectInvite(job)})}</div></div></>}</dialog>
 </PageContainer>;
}

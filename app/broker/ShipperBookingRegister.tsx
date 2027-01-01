'use client';
// Original Hercules routes/_app/jobs.tsx: PageHeader, KPI register, DataTable,
// and JobSheet drawer. Existing XDrive operational panels and authorization remain authoritative.
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Truck, UserX, XCircle, SlidersHorizontal } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '../components/workspace/hercules/original/components/ui/sheet';
import DataTable, { type Column } from '../components/workspace/hercules/original/components/data-table';
import PageContainer from '../components/workspace/hercules/original/components/page-container';
import PageHeader from '../components/workspace/hercules/original/components/page-header';
import KpiCard from '../components/workspace/hercules/original/components/kpi-card';
import Panel from '../components/workspace/hercules/original/components/panel';
import RouteCell from '../components/workspace/hercules/original/components/route-cell';
import StatusBadge from '../components/workspace/hercules/original/components/status-badge';
import type { Tone } from '../components/workspace/hercules/original/lib/status';
import { formatNumber } from '../components/workspace/hercules/original/lib/format';
import { Input } from '../components/workspace/hercules/original/components/ui/input';
import '../components/workspace/hercules/original/hercules-source-scoped.css';
import TableToolbar from '../components/workspace/hercules/original/components/table-toolbar';
import { Button } from '../components/workspace/hercules/original/components/ui/button';
import { useAuth } from '../components/AuthContext';
import { useCompanyWorkspaceData, type WorkspaceJob } from '../components/workspace/useCompanyWorkspaceData';
import { AlertBanner } from '../components/workspace/WorkspaceUI';
import JobLiveTrackingPanel from '../components/tracking/JobLiveTrackingPanel';
import DriverInstructionPanel from '../components/workspace/DriverInstructionPanel';
import { CompanyJobSheetPanel } from '../components/workspace/CompanyJobSheetPanel';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../lib/jobs/workspaceJobStage';

type Role = 'broker'|'customer';
export type BookingFilter = 'all'|'active'|'awaiting'|'awarded'|'allocated'|'in_progress'|'loaded'|'in_transit'|'completed'|'exceptions'|'photo_evidence';
const LOADED = new Set(['loaded','collected']);
const IN_TRANSIT = new Set(['in_transit','on_my_way_to_delivery','on_site_delivery']);
export function isBooking(job:WorkspaceJob) {
  const stage=classifyWorkspaceJobStage(job);
  return ['awarded','allocated','in_progress','completed'].includes(stage) ||
    (['cancelled','disputed'].includes(stage) && !!(job.awarded_carrier_company_id||job.assigned_company_id||job.assigned_driver_id||job.booking_reference));
}
export function bookingMatches(job:WorkspaceJob, filter:BookingFilter, role:Role) {
  if (!isBooking(job)) return false;
  const stage=classifyWorkspaceJobStage(job);
  if(filter==='all')return true;
  if(filter==='active')return ['awarded','allocated','in_progress'].includes(stage);
  if(filter==='awaiting')return stage==='awarded';
  if(filter==='awarded')return stage==='awarded'||(role==='broker'&&stage==='allocated');
  if(filter==='exceptions')return ['cancelled','disputed'].includes(stage);
  if(filter==='loaded')return LOADED.has(normalizedJobStatus(job));
  if(filter==='in_transit')return IN_TRANSIT.has(normalizedJobStatus(job));
  if(filter==='photo_evidence')return (job.delivery_photos?.length??0)>0;
  return stage===filter;
}
const ref=(j:WorkspaceJob)=>j.booking_reference||j.load_reference||j.load_ref||'XDL-'+j.id.slice(0,8).toUpperCase();
const when=(v?:string|null)=>v&&!Number.isNaN(Date.parse(v))?new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Not recorded';
const place=(town?:string|null,postcode?:string|null)=>({city:town||postcode||'Not recorded',region:postcode||'Not recorded'});
const contains=(term:string,...fields:(string|undefined|null)[])=>!term.trim()||fields.join(' ').toLowerCase().includes(term.trim().toLowerCase());
function tone(j:WorkspaceJob):Tone {const s=classifyWorkspaceJobStage(j);return s==='completed'||s==='allocated'?'success':s==='in_progress'?'info':s==='awarded'?'primary':s==='cancelled'||s==='disputed'?'danger':'neutral';}

function BookingSheet({job,role,onClose,canEdit}:{job:WorkspaceJob|null;role:Role;onClose:()=>void;canEdit:boolean}) {
  const router=useRouter();
  const stage=job&&classifyWorkspaceJobStage(job);
  const go=(href:string)=>{onClose();router.push(href);};
  // The original sheet geometry is retained. XDrive's existing authorized JobSheetPanel
  // supplies agreement, route, progress, exceptions, evidence, POD, invoice, payments and events.
  return <Sheet open={!!job} onOpenChange={open=>!open&&onClose()}><SheetContent closeLabel="Close booking" className="w-full max-w-full gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-xl">
      {job&&<>
        <SheetHeader className="border-b p-5 pr-14">
          <StatusBadge tone={tone(job)}>{workspaceJobOperationalLabel(job)}</StatusBadge>
          <SheetTitle className="pt-2 font-mono text-lg font-medium">{ref(job)}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">{job.client_name||'Customer not recorded'} &middot; {place(job.pickup_location,job.pickup_postcode).city} &rarr; {place(job.delivery_location,job.delivery_postcode).city}</SheetDescription>
        </SheetHeader>
        <div className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[['Collection',when(job.pickup_datetime)],['Delivery',when(job.delivery_datetime)],['Vehicle',job.vehicle_type?.replaceAll('_',' ')||'Not recorded'],['Delivery evidence',job.delivery_photos?.length?job.delivery_photos.length+' photo(s) recorded':'Not recorded in this feed']].map(([label,value])=><div key={label} className="min-w-0 rounded-lg border p-3"><p className="text-muted-foreground">{label}</p><p className="break-words font-medium">{value}</p></div>)}
          </div>
          <div className="flex flex-wrap gap-2">
            {role==='broker'&&<><Button onClick={()=>go('/broker/loads?job='+job.id)}>Open load</Button>{canEdit&&<Button variant="secondary" onClick={()=>go('/broker/jobs/'+job.id+'/edit')}>Edit Job</Button>}<Button variant="secondary" onClick={()=>go('/broker/compare-quotes?job='+job.id)}>Commercial</Button>{stage==='completed'&&<Button variant="secondary" onClick={()=>go('/broker/pod-review')}>POD review</Button>}</>}
            {role==='customer'&&<Button onClick={()=>go('/customer/jobs/'+job.id)}>Open booking</Button>}
          </div>
          {role==='broker'&&<>{job.awarded_carrier_company_id&&<JobLiveTrackingPanel jobId={job.id}/>}<DriverInstructionPanel jobId={job.id}/></>}
          <CompanyJobSheetPanel jobId={job.id} mode={role}/>
        </div>
      </>}
    </SheetContent></Sheet>;
}
export default function ShipperBookingRegister({role}:{role:Role}) {
  const data=useCompanyWorkspaceData();
  const router=useRouter();
  const params=useSearchParams();
  const {user}=useAuth();
  const [filter,setFilter]=useState<BookingFilter>('all');
  const [search,setSearch]=useState(params.get('job')||'');
  const [customer,setCustomer]=useState('');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [advanced,setAdvanced]=useState(false);
  const [selectedId,setSelectedId]=useState<string|null>(params.get('job'));
  const jobs=useMemo(()=>data.companyId?data.jobs.filter(j=>j.company_id===data.companyId&&isBooking(j)):[],[data.companyId,data.jobs]);
  const available=data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  const count=(f:BookingFilter)=>jobs.filter(j=>bookingMatches(j,f,role)).length;
  const rows=jobs.filter(j=>bookingMatches(j,filter,role)&&contains(search,ref(j),j.id,j.load_reference,j.customer_reference,j.client_name,j.pickup_location,j.pickup_postcode,j.delivery_location,j.delivery_postcode)&&contains(customer,j.client_name)&&contains(from,j.pickup_location,j.pickup_postcode)&&contains(to,j.delivery_location,j.delivery_postcode));
  const selected=jobs.find(j=>j.id===selectedId)||null;
  const canEdit=role==='broker'&&!!selected&&selected.company_id===data.companyId&&['owner','admin','dispatcher'].includes((user?.membershipRole||'').trim().toLowerCase());
  const filters:{value:BookingFilter;label:string}[]=[{value:'all',label:'All'},{value:'active',label:'Active'},{value:'awaiting',label:'Awaiting driver'},{value:'awarded',label:role==='broker'?'Awarded / Allocated':'Awarded'},{value:'allocated',label:'Allocated'},{value:'in_progress',label:'On the road'},...(role==='broker'?[{value:'loaded' as const,label:'Loaded'},{value:'in_transit' as const,label:'In Transit'}]:[{value:'photo_evidence' as const,label:'Photo Evidence'}]),{value:'completed',label:'Completed'},{value:'exceptions',label:'Exceptions'}];
  const columns:Column<WorkspaceJob>[]=[
    {key:'ref',header:'Job',cell:j=><span className="font-mono text-sm font-medium">{ref(j)}</span>,sortValue:ref},
    {key:'customer',header:'Customer',cell:j=>j.client_name||'Not recorded',sortValue:j=>j.client_name||'',className:'max-lg:hidden'},
    {key:'route',header:'Route',cell:j=><RouteCell origin={place(j.pickup_location,j.pickup_postcode)} destination={place(j.delivery_location,j.delivery_postcode)}/>},
    {key:'carrier',header:'Carrier / driver',className:'max-xl:hidden',cell:j=><div className="flex flex-col"><span>{j.awarded_carrier_company_id||j.assigned_company_id?'Carrier awarded':'Carrier not recorded'}</span><span className="text-muted-foreground">{j.assigned_driver_id?'Driver assigned':'Driver not assigned'}</span></div>},
    {key:'collect',header:'Collection',cell:j=>when(j.pickup_datetime),sortValue:j=>j.pickup_datetime||'',className:'max-md:hidden'},
    {key:'value',header:'Charge',align:'right',cell:()=> <span className="text-muted-foreground">See agreement</span>,className:'max-lg:hidden'},
    {key:'status',header:'Status',cell:j=><StatusBadge tone={tone(j)}>{workspaceJobOperationalLabel(j)}</StatusBadge>,sortValue:j=>workspaceJobOperationalLabel(j)}
  ];
  const clear=()=>{setSearch('');setCustomer('');setFrom('');setTo('');setSelectedId(null);if(params.get('job'))router.replace(role==='broker'?'/broker/jobs':'/customer/bookings');};
  const field=(label:string,value:string,set:(v:string)=>void)=><label className="flex min-w-0 flex-col gap-1 text-sm">{label}<Input value={value} onChange={e=>set(e.target.value)}/></label>;
  return <div className="hercules-original-surface" data-hercules-shipper-bookings={role}><PageContainer>
    <PageHeader eyebrow="Operations" title="Bookings" description="Every booking from award to delivery. Award and driver assignment are separate steps: open a job to view progress, POD and invoice details." actions={<Button variant="secondary" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>}/>
    {data.error&&<AlertBanner tone="danger">{data.error}</AlertBanner>}
    {!data.loading&&!available&&<AlertBanner tone="warning">Booking records are unavailable or incomplete. Counts may be unavailable.</AlertBanner>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button type="button" className="text-left cursor-pointer" aria-pressed={filter==='awaiting'} onClick={()=>setFilter('awaiting')}><KpiCard label="Awaiting driver" icon={UserX} value={available?formatNumber(count('awaiting')):null} tone="accent"/></button>
      <button type="button" className="text-left cursor-pointer" aria-pressed={filter==='in_progress'} onClick={()=>setFilter('in_progress')}><KpiCard label="On the road" icon={Truck} value={available?formatNumber(count('in_progress')):null}/></button>
      <button type="button" className="text-left cursor-pointer" aria-pressed={filter==='completed'} onClick={()=>setFilter('completed')}><KpiCard label="Completed" icon={CheckCircle2} value={available?formatNumber(count('completed')):null} tone="success"/></button>
      <button type="button" className="text-left cursor-pointer" aria-pressed={filter==='exceptions'} onClick={()=>setFilter('exceptions')}><KpiCard label="Failed, partial or cancelled" icon={XCircle} value={available?formatNumber(count('exceptions')):null} tone="danger"/></button>
    </div>
    <Panel><TableToolbar search={search} onSearch={setSearch} placeholder="Job, customer, carrier, driver..." filters={filters.map(f=>({...f,count:available?count(f.value):undefined}))} value={filter} onChange={f=>{setFilter(f);setSelectedId(null);}}><Button variant="secondary" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={16}/> Filters</Button></TableToolbar>
      {advanced&&<div className="grid gap-3 border-t p-4 sm:grid-cols-2 lg:grid-cols-4">{field('Customer',customer,setCustomer)}{field('Collection',from,setFrom)}{field('Delivery',to,setTo)}<Button variant="secondary" onClick={clear}>Clear</Button></div>}
      {data.loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading bookings...</p>:<DataTable rows={rows} columns={columns} rowKey={j=>j.id} onRowClick={j=>setSelectedId(j.id)} initialSort={{key:'collect',dir:'asc'}} emptyTitle={available?'No bookings in this view':'Booking data unavailable'} emptyDescription={available?'Try another search or filter.':'Refresh to retry the connection.'}/>}
    </Panel>
    <BookingSheet job={selected} role={role} onClose={()=>setSelectedId(null)} canEdit={canEdit}/>
  </PageContainer></div>;
}

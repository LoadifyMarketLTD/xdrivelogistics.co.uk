'use client';
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FilePen, Handshake, Plus, Truck, XIcon } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import DataTable, { type Column } from './data-table';
import KpiCard from './kpi-card';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import RouteCell from './route-cell';
import StatusBadge, { type Tone } from './status-badge';
import TableToolbar from './table-toolbar';
import { Button } from './original-button';
import { customerLoadActions } from './my-loads-model';
import { useAuth } from '../../AuthContext';
import { useCompanyWorkspaceData, type WorkspaceJob, type WorkspaceBid } from '../useCompanyWorkspaceData';
import { AlertBanner } from '../WorkspaceUI';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { isCapabilityAllowedForPath } from '../../../../lib/roleCapabilities';
import { resolveWorkspaceRole } from '../../../../lib/workspaceRole';

type Role = 'broker' | 'customer';
type Filter = 'all' | 'draft' | 'open' | 'quoted' | 'awarded' | 'allocated' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'draft', label: 'Drafts' },
  { value: 'open', label: 'Published' }, { value: 'quoted', label: 'Quoted' },
  { value: 'awarded', label: 'Awarded' }, { value: 'allocated', label: 'Allocated' },
  { value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' },
  { value: 'expired', label: 'Expired' }, { value: 'cancelled', label: 'Cancelled' }
];
const ref = (job: WorkspaceJob) => job.load_reference || job.load_ref || 'XDL-' + job.id.slice(0, 8).toUpperCase();
const money = (value: number | null | undefined, currency = 'GBP') => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'GBP' }).format(value) : 'Not recorded';
const when = (value?: string | null) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('en-GB', {dateStyle:'medium',timeStyle:'short'}) : 'Not recorded';
const place = (town?: string | null, postcode?: string | null) => ({city: town || postcode || 'Not recorded', region: postcode || ''});
const pending = (bids: WorkspaceBid[]) => bids.filter(b => b.status === 'submitted').length;
const matches = (job: WorkspaceJob, count: number, filter: Filter) => {
  const stage = classifyWorkspaceJobStage(job);
  const status = normalizedJobStatus(job);
  if (filter === 'all') return true;
  if (filter === 'draft') return status === 'draft';
  if (filter === 'open') return stage === 'open' && status !== 'draft' && count === 0 && status !== 'quoted';
  if (filter === 'quoted') return stage === 'open' && status !== 'draft' && (count > 0 || status === 'quoted');
  return stage === filter;
};
function tone(job: WorkspaceJob): Tone {
  switch (classifyWorkspaceJobStage(job)) {
    case 'open': return normalizedJobStatus(job) === 'draft' ? 'neutral' : 'primary';
    case 'awarded': case 'allocated': case 'completed': return 'success';
    case 'in_progress': return 'info';
    case 'cancelled': case 'disputed': return 'danger';
    case 'expired': return 'warning';
    default: return 'neutral';
  }
}
function Info({ label, value }: {label:string; value:string}) {
  return <div className="min-w-0 rounded-lg border p-2.5"><p className="text-muted-foreground">{label}</p><p className="break-words pt-0.5 font-medium text-foreground">{value}</p></div>;
}
// Original Hercules LoadDetailSheet composition. Radix is the installed dialog primitive;
// operational actions are the existing XDrive destinations, never Hercules demo mutations.
function LoadDetailSheet({load, bids, quotesAvailable, onClose, role, canEdit}: {
  load: WorkspaceJob | null; bids: WorkspaceBid[]; quotesAvailable:boolean; onClose:()=>void; role:Role; canEdit:boolean;
}) {
  const router = useRouter();
  const stage = load && classifyWorkspaceJobStage(load);
  const customerActions = customerLoadActions(stage || "unknown", pending(bids), load?.awarded_carrier_company_id);
  const quotes = [...bids].sort((a,b)=>(a.bid_price_gbp??a.amount??Infinity)-(b.bid_price_gbp??b.amount??Infinity));
  const go = (href:string) => {onClose(); router.push(href);};
  return <Dialog.Root open={!!load} onOpenChange={open=>!open&&onClose()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/10"/>
      <Dialog.Content data-slot="sheet-content" className="fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col overflow-y-auto border-l bg-popover bg-clip-padding p-0 text-sm text-popover-foreground shadow-lg sm:max-w-xl">
        {load && <>
          <div data-slot="sheet-header" className="flex flex-col gap-1.5 border-b p-5 pr-14">
            <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge></div>
            <Dialog.Title className="pt-2 text-lg font-medium">{place(load.pickup_location,load.pickup_postcode).city} &rarr; {place(load.delivery_location,load.delivery_postcode).city}</Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground"><span className="font-mono">{ref(load)}</span> &middot; {load.client_name || 'Customer not recorded'}</Dialog.Description>
          </div>
          <div className="space-y-5 p-5">
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <Info label="Vehicle" value={(load.requested_vehicle_label || load.vehicle_type || 'Not recorded').replaceAll('_',' ')}/>
              <Info label="Weight" value={load.weight_kg == null ? load.weight || 'Not recorded' : String(load.weight_kg)+' kg'}/>
              <Info label="Pallets" value={load.pallets == null ? 'Not recorded' : String(load.pallets)}/>
              <Info label="Cargo" value={load.requested_cargo_label || load.cargo_type || 'Not recorded'}/>
              <Info label="Dimensions" value={load.dimensions || 'Not recorded'}/>
              <Info label="Budget" value={money(load.budget_amount)}/>
            </div>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Stops</h3>
              <ol className="relative space-y-2 border-l pl-4">
                <li className="relative"><span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#0E3FA9] ring-2 ring-card"/><p className="text-sm font-medium">Collect &middot; {place(load.pickup_location,load.pickup_postcode).city} {load.pickup_postcode}</p><p className="text-xs text-muted-foreground">{when(load.pickup_datetime)}</p></li>
                <li className="relative"><span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#F5A300] ring-2 ring-card"/><p className="text-sm font-medium">Deliver &middot; {place(load.delivery_location,load.delivery_postcode).city} {load.delivery_postcode}</p><p className="text-xs text-muted-foreground">{when(load.delivery_datetime)}</p></li>
              </ol>
            </section>
            {load.booking_reference && <button type="button" className="flex w-full items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-left" onClick={()=>go(role==='broker'?'/broker/jobs?job='+load.id:'/customer/jobs/'+load.id)}><Truck className="size-4 text-green-700"/><span className="flex-1 text-sm">Booking: <span className="font-mono font-semibold">{load.booking_reference}</span></span><StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge></button>}
            <div className="flex flex-wrap gap-2">
              {role==='broker' && <Button size="sm" onClick={()=>go('/broker/compare-quotes?job='+load.id)}>Quotes &amp; award</Button>}
              {role==='broker' && canEdit && <Button size="sm" variant="secondary" onClick={()=>go('/broker/jobs/'+load.id+'/edit')}>Edit Job</Button>}
              {role==='broker' && <Button size="sm" variant="secondary" onClick={()=>go('/broker/jobs?job='+load.id)}>Job view</Button>}
              {role==='broker' && stage==='completed' && <Button size="sm" variant="secondary" onClick={()=>go('/broker/pod-review')}>POD</Button>}
              {role==='customer' && customerActions.reviewQuotesHref && <Button size="sm" onClick={()=>go(customerActions.reviewQuotesHref!)}>Review quotes</Button>}
              {role==='customer' && <Button size="sm" variant="secondary" onClick={()=>go('/customer/jobs/'+load.id)}>{customerActions.detailLabel}</Button>}
            </div>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Compare quotes ({quotesAvailable?quotes.length:'Unavailable'})</h3>
              {!quotesAvailable ? <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Quote data unavailable or incomplete.</p> : quotes.length===0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No quotes recorded.</p> : <ul className="space-y-2">{quotes.map(q=><li key={q.id} className={'rounded-lg border p-3'+(q.status==='accepted'?' border-green-200 bg-green-50':'')}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-medium">{q.companies?.name || 'Carrier not recorded'}</p><p className="text-xs text-muted-foreground">{q.message || ''} &middot; {when(q.created_at)}</p></div><p className="font-semibold">{money(q.bid_price_gbp??q.amount,q.bid_price_gbp!=null?'GBP':q.currency||'GBP')}</p></div><div className="pt-2"><StatusBadge tone={q.status==='accepted'?'success':q.status==='rejected'?'danger':'neutral'}>{q.status}</StatusBadge></div></li>)}</ul>}
            </section>
          </div>
        </>}
        <Dialog.Close asChild><Button size="icon-sm" variant="ghost" className="absolute right-4 top-4" aria-label="Close"><XIcon/></Button></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

// Original Hercules routes/_app/loads.tsx: PageHeader, four KPIs, Panel,
// TableToolbar, DataTable, RouteCell, status badges, LoadDetailSheet.
export default function HerculesMyLoads({role}:{role:Role}) {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const [filter,setFilter] = useState<Filter>('all');
  const [search,setSearch] = useState('');
  const [reference,setReference] = useState(params.get('job')||'');
  const [customer,setCustomer] = useState(params.get('customer')||'');
  const [pickup,setPickup] = useState('');
  const [delivery,setDelivery] = useState('');
  const [vehicle,setVehicle] = useState('');
  const [date,setDate] = useState('');
  const [selectedId,setSelectedId] = useState<string|null>(params.get('job'));
  const mine = useMemo(()=>data.companyId?data.jobs.filter(j=>j.company_id===data.companyId):[],[data.jobs,data.companyId]);
  const bidsByJob = useMemo(()=>{const m=new Map<string,WorkspaceBid[]>(); for(const b of data.bids){const list=m.get(b.job_id)||[];list.push(b);m.set(b.job_id,list);}return m;},[data.bids]);
  const quotesAvailable = data.datasets.bids.availability==='available'&&!data.datasets.bids.partialData&&!data.datasets.bids.limitedData;
  const jobsAvailable = data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  const count = (j:WorkspaceJob)=>pending(bidsByJob.get(j.id)||[]);
  const contains = (term:string, ...fields:(string|null|undefined)[])=>!term.trim()||fields.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  const rows = mine.filter(j=>matches(j,count(j),filter)&&contains(search,ref(j),j.id,j.pickup_location,j.pickup_postcode,j.delivery_location,j.delivery_postcode,j.client_name,j.cargo_type,j.vehicle_type,j.booking_reference,j.customer_reference)&&contains(reference,ref(j),j.id,j.booking_reference,j.customer_reference)&&contains(customer,j.client_name)&&contains(pickup,j.pickup_location,j.pickup_postcode)&&contains(delivery,j.delivery_location,j.delivery_postcode)&&contains(vehicle,j.vehicle_type?.replaceAll('_',' '))&&(!date||j.pickup_datetime?.slice(0,10)===date)).sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)));
  const selected = mine.find(j=>j.id===selectedId)||null;
  const postHref = '/'+role+'/post-load';
  const canPost = !!user && isCapabilityAllowedForPath(postHref,user.role==='guest'?null:user.role,{...user,workspaceRole:resolveWorkspaceRole(user)});
  const canEdit = !!selected && selected.company_id===data.companyId && ['owner','admin','dispatcher'].includes((user?.membershipRole||'').trim().toLowerCase());
  const columns: Column<WorkspaceJob>[] = [
    {key:'ref',header:'Load',cell:j=><span className="font-mono text-xs font-medium">{ref(j)}</span>,sortValue:ref},
    {key:'route',header:'Route',cell:j=><RouteCell origin={place(j.pickup_location,j.pickup_postcode)} destination={place(j.delivery_location,j.delivery_postcode)}/>},
    {key:'customer',header:'Customer',cell:j=>j.client_name||'Not recorded',className:'max-lg:hidden'},
    {key:'collect',header:'Collection',cell:j=>when(j.pickup_datetime),sortValue:j=>j.pickup_datetime||'',className:'max-xl:hidden'},
    {key:'vis',header:'Visibility',cell:()=> <span className="text-muted-foreground">Not recorded</span>,className:'max-md:hidden'},
    {key:'quotes',header:'Quotes',align:'right',cell:j=>quotesAvailable?count(j):'Unavailable',sortValue:count},
    {key:'budget',header:'Budget',align:'right',cell:j=>money(j.budget_amount),sortValue:j=>j.budget_amount??-1},
    {key:'status',header:'Status',cell:j=><StatusBadge tone={tone(j)}>{workspaceJobOperationalLabel(j)}</StatusBadge>},
  ];
  const countFilter = (f:Filter)=>mine.filter(j=>matches(j,count(j),f)).length;
  const clear = ()=>{setSearch('');setReference('');setCustomer('');setPickup('');setDelivery('');setDate('');setVehicle('');setSelectedId(null);if(params.get('job')||params.get('customer'))router.replace('/'+role+'/loads');};
  return <PageContainer className="hercules-my-loads">
    <PageHeader eyebrow="Freight exchange" title="My Loads" description="Your postings and the quotes they receive. Compare, accept and award, then a booking is created for driver assignment." actions={<><Button variant="secondary" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>{canPost&&<Button onClick={()=>router.push(postHref)}><Plus className="size-4"/>Post load</Button>}</>}/>
    {data.error&&<AlertBanner tone="danger">{data.error}</AlertBanner>}
    {!data.loading&&(!jobsAvailable||!quotesAvailable)&&<AlertBanner tone="warning">Some load or quote records are unavailable or incomplete. Counts may be unavailable.</AlertBanner>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Live postings" value={jobsAvailable?mine.filter(j=>classifyWorkspaceJobStage(j)==='open'&&normalizedJobStatus(j)!=='draft').length:null} icon={<Handshake className="size-4"/>}/>
      <KpiCard label="Quotes to review" value={jobsAvailable&&quotesAvailable?mine.reduce((n,j)=>n+count(j),0):null} icon={<Handshake className="size-4"/>} tone="accent"/>
      <KpiCard label="Awarded" value={jobsAvailable?countFilter('awarded'):null} icon={<Truck className="size-4"/>} tone="success" to={'/'+role+'/jobs'}/>
      <KpiCard label="Drafts" value={jobsAvailable?countFilter('draft'):null} icon={<FilePen className="size-4"/>} tone="neutral"/>
    </div>
    <Panel>
      <TableToolbar search={search} onSearch={setSearch} placeholder="Reference, city, customer, cargo..." value={filter} onChange={setFilter} filters={filters.map(f=>({...f,count:jobsAvailable&&(quotesAvailable||!['open','quoted'].includes(f.value))?countFilter(f.value):null}))}/>
      <details className="border-b px-4 py-2 text-sm"><summary className="cursor-pointer font-medium text-muted-foreground">Additional filters</summary><div className="mt-2 flex flex-wrap items-end gap-2">{([{label:'Reference',value:reference,set:setReference},{label:'Pickup',value:pickup,set:setPickup},{label:'Delivery',value:delivery,set:setDelivery},...(role==='broker'?[{label:'Vehicle',value:vehicle,set:setVehicle},{label:'Customer',value:customer,set:setCustomer}]:[])]).map(f=><label key={f.label} className="flex min-w-0 flex-col gap-1 text-xs">{f.label}<input className="h-9 rounded border bg-background px-2 text-sm" value={f.value} onChange={e=>f.set(e.target.value)}/></label>)}{role==='customer'&&<label className="flex flex-col gap-1 text-xs">Collection date<input type="date" className="h-9 rounded border bg-background px-2 text-sm" value={date} onChange={e=>setDate(e.target.value)}/></label>}<Button variant="secondary" size="sm" onClick={clear}>Clear</Button></div></details>
      {data.loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading loads...</p>:<DataTable rows={rows} columns={columns} rowKey={j=>j.id} onRowClick={j=>setSelectedId(j.id)} pageSize={12} emptyTitle={jobsAvailable?'No loads to show':'Load data unavailable'} emptyDescription={jobsAvailable?(canPost?'Post a load to the exchange, or change the filter.':'Try a different search or filter.'):'Refresh to retry the connection.'}/>}
    </Panel>
    <LoadDetailSheet load={selected} bids={selected?bidsByJob.get(selected.id)||[]:[]} quotesAvailable={quotesAvailable} onClose={()=>setSelectedId(null)} role={role} canEdit={canEdit}/>
  </PageContainer>;
}

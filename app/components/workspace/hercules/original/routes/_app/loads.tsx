'use client';
import {useMemo,useState,type ReactNode} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {FilePen,Handshake,Plus,RefreshCw,Truck} from "lucide-react";
import dynamic from "next/dynamic";
import {formatDateTime,formatMoney,formatMoneyExact} from "../../lib/format";
import HerculesPostLoad from "../../../post-load";
import DataTable,{type Column} from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import RouteCell from "../../components/route-cell";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import {Button} from "../../components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "../../components/ui/dialog";
import {Input} from "../../components/ui/input";
import {Field,FieldGroup,FieldLabel} from "../../components/ui/field";
import {NativeSelect,NativeSelectOption} from "../../components/ui/native-select";
import {OwnedLoadDetailSheet as LoadDetailSheet} from "./-components/load-detail-sheet";
import {filters,ref,money,when,place,loadVisibilityMeta,loadStatusMeta,pending,matches,type Role,type Filter} from "../../../my-loads-detail-adapter";
import {useAuth} from "../../../../../AuthContext";
import {useCompanyWorkspaceData,type WorkspaceJob,type WorkspaceBid,type WorkspaceDataState} from "../../../../useCompanyWorkspaceData";
import { Alert } from "../../components/ui/alert";
import {classifyWorkspaceJobStage,normalizedJobStatus} from "../../../../../../../lib/jobs/workspaceJobStage";
import {isCapabilityAllowedForPath} from "../../../../../../../lib/roleCapabilities";
import {resolveWorkspaceRole} from "../../../../../../../lib/workspaceRole";
import "../../hercules-source-scoped.css";
const LoadPostingForm=dynamic(()=>import("../../../../LoadPostingForm"));
type RegisterData = Pick<WorkspaceDataState,'companyId'|'jobs'|'bids'|'loading'|'error'> & {
  datasets: Pick<WorkspaceDataState['datasets'],'jobs'|'bids'>;
  refresh:()=>Promise<void>;
};
type RegisterProps={role:Role;adminActions?:(id:string,close:()=>void,refresh:()=>Promise<void>)=>ReactNode;adminError?:string|null;adminMessage?:string|null;ownerNotice?:ReactNode};
export default function LoadsPage(props:Omit<RegisterProps,'ownerNotice'>&{role:Exclude<Role,'driver'>}) {
  const data=useCompanyWorkspaceData({ownedLoads:props.role==='admin'});
  return <OwnedLoadsRegister {...props} data={data}/>;
}
export function OwnedLoadsRegister({role,adminActions,adminError,adminMessage,ownerNotice,data}:RegisterProps&{data:RegisterData}) {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const [filter,setFilter] = useState<Filter>('all');
  const [advanced,setAdvanced]=useState(false);
  const [postOpen,setPostOpen]=useState(false);
  const originalFilters=new Set<Filter>(['all','draft','open','quoted','awarded','expired']);
  const [search,setSearch] = useState('');
  const [reference,setReference] = useState(params.get('job')||'');
  const [customer,setCustomer] = useState(params.get('customer')||'');
  const [pickup,setPickup] = useState('');
  const [delivery,setDelivery] = useState('');
  const [vehicle,setVehicle] = useState('');
  const [date,setDate] = useState('');
  const [selectedId,setSelectedId] = useState<string|null>(params.get('job'));
  const companyScopeReady = !!user?.companyId && user.companyId === data.companyId && (role!=='driver'||resolveWorkspaceRole(user)==='owner_driver');
  const mine = useMemo(()=>companyScopeReady?data.jobs.filter(j=>j.company_id===data.companyId):[],[data.jobs,data.companyId,companyScopeReady]);
  const bidsByJob = useMemo(()=>{const m=new Map<string,WorkspaceBid[]>(); for(const b of data.bids){const list=m.get(b.job_id)||[];list.push(b);m.set(b.job_id,list);}return m;},[data.bids]);
  const quotesAvailable = companyScopeReady&&data.datasets.bids.availability==='available'&&!data.datasets.bids.partialData&&!data.datasets.bids.limitedData;
  const jobsAvailable = companyScopeReady&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  const count = (j:WorkspaceJob)=>pending(bidsByJob.get(j.id)||[]);
  const contains = (term:string, ...fields:(string|null|undefined)[])=>!term.trim()||fields.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  const rows = mine.filter(j=>matches(j,count(j),filter)&&contains(search,ref(j),j.id,j.pickup_location,j.pickup_postcode,j.delivery_location,j.delivery_postcode,j.client_name,j.cargo_type,j.vehicle_type,j.booking_reference,j.customer_reference)&&contains(reference,ref(j),j.id,j.booking_reference,j.customer_reference)&&contains(customer,j.client_name)&&contains(pickup,j.pickup_location,j.pickup_postcode)&&contains(delivery,j.delivery_location,j.delivery_postcode)&&contains(vehicle,j.vehicle_type?.replaceAll('_',' '))&&(!date||j.pickup_datetime?.slice(0,10)===date)).sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)));
  const selected = mine.find(j=>j.id===selectedId)||null;
  const postHref = '/'+role+'/post-load';
  const canPost = !!user && isCapabilityAllowedForPath(postHref,user.role==='guest'?null:user.role,{...user,workspaceRole:resolveWorkspaceRole(user)});
  const canEdit = role!=='driver' && !!selected && selected.company_id===data.companyId && ['owner','admin','dispatcher'].includes((user?.membershipRole||'').trim().toLowerCase());
  const columns: Column<WorkspaceJob>[] = [
    {key:'ref',header:'Load',cell:j=><span className="font-mono text-xs font-medium">{ref(j)}</span>,sortValue:ref},
    {key:'route',header:'Route',cell:j=><RouteCell origin={place(j.pickup_location,j.pickup_postcode)} destination={place(j.delivery_location,j.delivery_postcode)}/>},
    {key:'customer',header:'Customer',cell:j=>j.client_name||'Not recorded',className:'max-lg:hidden'},
    {key:'collect',header:'Collection',cell:j=>j.pickup_datetime&&Number.isFinite(Date.parse(j.pickup_datetime))?<time dateTime={j.pickup_datetime} title={when(j.pickup_datetime)}>{formatDateTime(j.pickup_datetime)}</time>:'Not recorded',sortValue:j=>j.pickup_datetime||'',className:'max-xl:hidden'},
    {key:'vis',header:'Visibility',cell:j=><StatusBadge tone={loadVisibilityMeta(j).tone} dot={false}>{loadVisibilityMeta(j).label}</StatusBadge>,className:'max-md:hidden'},
    {key:'quotes',header:'Quotes',align:'right',cell:j=>quotesAvailable?(count(j)||'-'):'Unavailable',sortValue:count},
    {key:'budget',header:'Budget',align:'right',cell:j=>j.budget_amount!=null&&Number.isFinite(j.budget_amount)?(Number.isInteger(j.budget_amount)?formatMoney(j.budget_amount*100):formatMoneyExact(j.budget_amount*100)):money(j.budget_amount),sortValue:j=>j.budget_amount??-1},
    {key:'status',header:'Status',cell:j=><StatusBadge tone={loadStatusMeta(j,quotesAvailable?count(j):0).tone}>{loadStatusMeta(j,quotesAvailable?count(j):0).label}</StatusBadge>},
  ];
  const countFilter = (f:Filter)=>mine.filter(j=>matches(j,count(j),f)).length;
  const clear = ()=>{setFilter('all');setSearch('');setReference('');setCustomer('');setPickup('');setDelivery('');setDate('');setVehicle('');setSelectedId(null);if(params.get('job')||params.get('customer'))router.replace(role==='admin'?'/admin/jobs?view=my-loads':role==='driver'?'/driver/posted-loads':'/'+role+'/loads');};
  return (
    <div className="hercules-original-surface" data-hercules-my-loads><PageContainer>
      <PageHeader
        eyebrow="Freight exchange"
        title="My Loads"
        description="Your postings and the quotes they receive. Compare, accept and award, then a booking is created for driver assignment."
        actions={canPost?<Button onClick={()=>setPostOpen(true)}><Plus className="size-4"/>Post load</Button>:undefined}
      />
      {ownerNotice}{data.error&&<Alert variant="destructive">{data.error}</Alert>}{adminError&&<Alert variant="destructive">{adminError}</Alert>}{adminMessage&&<p role="status" className="rounded-lg border p-3 text-sm">{adminMessage}</p>}
      {!data.loading&&(!jobsAvailable||!quotesAvailable)&&<Alert>Some load or quote records are unavailable or incomplete. Counts may be unavailable.</Alert>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live postings" value={jobsAvailable?String(mine.filter(j=>classifyWorkspaceJobStage(j)==='open'&&normalizedJobStatus(j)!=='draft').length):null} icon={Handshake} />
        <KpiCard label="Quotes to review" value={jobsAvailable&&quotesAvailable?String(mine.reduce((n,j)=>n+count(j),0)):null} icon={Handshake} tone="accent" />
        <KpiCard label="Awarded" value={jobsAvailable?String(countFilter("awarded")):null} icon={Truck} tone="success" to={role==='driver'?undefined:"/"+role+"/jobs"} />
        <KpiCard label="Drafts" value={jobsAvailable?String(countFilter("draft")):null} icon={FilePen} tone="neutral" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Reference, city, customer, cargo…"
          value={filter}
          onChange={setFilter}
          filters={filters.filter(f=>originalFilters.has(f.value)).map(f=>({...f,count:jobsAvailable&&(quotesAvailable||!["open","quoted"].includes(f.value))?countFilter(f.value):undefined}))}
        ><Button variant="secondary" size="icon-sm" aria-label="Refresh" title="Refresh" disabled={data.loading} onClick={()=>void data.refresh()}><RefreshCw className="size-4"/></Button><Button variant="secondary" size="sm" onClick={()=>setAdvanced(true)}>Filters{!originalFilters.has(filter)?": "+(filters.find(f=>f.value===filter)?.label||filter):""}</Button></TableToolbar>
      <Dialog open={advanced} onOpenChange={setAdvanced}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Filter loads</DialogTitle><DialogDescription>Filter the authorised records by additional operational criteria.</DialogDescription></DialogHeader>
        <FieldGroup className="gap-4">
          <Field><FieldLabel htmlFor="load-stage-filter">Status</FieldLabel><NativeSelect id="load-stage-filter" className="w-full" value={filter} onChange={e=>setFilter(e.target.value as Filter)}>{filters.map(f=><NativeSelectOption key={f.value} value={f.value}>{f.label}</NativeSelectOption>)}</NativeSelect></Field>
          <div className="grid gap-4 sm:grid-cols-2">{([{label:'Reference',value:reference,set:setReference},{label:'Pickup',value:pickup,set:setPickup},{label:'Delivery',value:delivery,set:setDelivery},...(role!=='customer'?[{label:'Vehicle',value:vehicle,set:setVehicle},{label:'Customer',value:customer,set:setCustomer}]:[])]).map(f=><Field key={f.label}><FieldLabel htmlFor={'load-filter-'+f.label}>{f.label}</FieldLabel><Input id={'load-filter-'+f.label} value={f.value} onChange={e=>f.set(e.target.value)}/></Field>)}
          {role==='customer'&&<Field><FieldLabel htmlFor="load-collection-date">Collection date</FieldLabel><Input id="load-collection-date" type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field>}</div>
        </FieldGroup>
        <DialogFooter><Button variant="secondary" onClick={clear}>Clear</Button><Button onClick={()=>setAdvanced(false)}>Done</Button></DialogFooter>
      </DialogContent></Dialog>

        {data.loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading loads...</p>:<DataTable
          rows={rows}
          columns={columns}
          rowKey={(l) => l.id}
          onRowClick={j=>setSelectedId(j.id)}
          pageSize={12}
          emptyTitle={jobsAvailable?"No loads to show":"Load data unavailable"}
          emptyDescription={jobsAvailable?(canPost?"Post a load to the exchange, or change the filter.":"Try a different search or filter."):"Refresh to retry the connection."}
        />}
      </Panel>
      {postOpen&&canPost&&<HerculesPostLoad onDismiss={()=>{setPostOpen(false);void data.refresh();}}><LoadPostingForm mode={role==='driver'?'owner':role}/></HerculesPostLoad>}
      <LoadDetailSheet load={selected} bids={selected?bidsByJob.get(selected.id)||[]:[]} quotesAvailable={quotesAvailable} onClose={()=>setSelectedId(null)} role={role} canEdit={canEdit} canPost={canPost} adminActions={selected&&adminActions?adminActions(selected.id,()=>setSelectedId(null),data.refresh):undefined}/>
    </PageContainer></div>
  );
}

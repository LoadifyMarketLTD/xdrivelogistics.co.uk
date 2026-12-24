'use client';
import {useMemo,useState,type ReactNode} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {FilePen,Handshake,Plus,Truck} from "lucide-react";
import DataTable,{type Column} from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import RouteCell from "../../components/route-cell";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import {Button} from "../../components/ui/button";
import {OwnedLoadDetailSheet as LoadDetailSheet} from "./-components/load-detail-sheet";
import {filters,ref,money,when,place,visibilityLabel,pending,matches,tone,type Role,type Filter} from "../../../my-loads-detail-adapter";
import {useAuth} from "../../../../../AuthContext";
import {useCompanyWorkspaceData,type WorkspaceJob,type WorkspaceBid} from "../../../../useCompanyWorkspaceData";
import { Alert } from "../../components/ui/alert";
import {classifyWorkspaceJobStage,normalizedJobStatus,workspaceJobOperationalLabel} from "../../../../../../../lib/jobs/workspaceJobStage";
import {isCapabilityAllowedForPath} from "../../../../../../../lib/roleCapabilities";
import {resolveWorkspaceRole} from "../../../../../../../lib/workspaceRole";
import "../../hercules-source-scoped.css";
export default function LoadsPage({role,adminActions,adminError,adminMessage}:{role:Role;adminActions?:(id:string,close:()=>void,refresh:()=>Promise<void>)=>ReactNode;adminError?:string|null;adminMessage?:string|null}) {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData({ownedLoads:role==='admin'});
  const [filter,setFilter] = useState<Filter>('all');
  const [search,setSearch] = useState('');
  const [reference,setReference] = useState(params.get('job')||'');
  const [customer,setCustomer] = useState(params.get('customer')||'');
  const [pickup,setPickup] = useState('');
  const [delivery,setDelivery] = useState('');
  const [vehicle,setVehicle] = useState('');
  const [date,setDate] = useState('');
  const [selectedId,setSelectedId] = useState<string|null>(params.get('job'));
  const companyScopeReady = !!user?.companyId && user.companyId === data.companyId;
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
  const canEdit = !!selected && selected.company_id===data.companyId && ['owner','admin','dispatcher'].includes((user?.membershipRole||'').trim().toLowerCase());
  const columns: Column<WorkspaceJob>[] = [
    {key:'ref',header:'Load',cell:j=><span className="font-mono text-xs font-medium">{ref(j)}</span>,sortValue:ref},
    {key:'route',header:'Route',cell:j=><RouteCell origin={place(j.pickup_location,j.pickup_postcode)} destination={place(j.delivery_location,j.delivery_postcode)}/>},
    {key:'customer',header:'Customer',cell:j=>j.client_name||'Not recorded',className:'max-lg:hidden'},
    {key:'collect',header:'Collection',cell:j=>when(j.pickup_datetime),sortValue:j=>j.pickup_datetime||'',className:'max-xl:hidden'},
    {key:'vis',header:'Visibility',cell:j=><StatusBadge tone={visibilityLabel(j)==="Public exchange"?"primary":"neutral"}>{visibilityLabel(j)}</StatusBadge>,className:'max-md:hidden'},
    {key:'quotes',header:'Quotes',align:'right',cell:j=>quotesAvailable?count(j):'Unavailable',sortValue:count},
    {key:'budget',header:'Budget',align:'right',cell:j=>money(j.budget_amount),sortValue:j=>j.budget_amount??-1},
    {key:'status',header:'Status',cell:j=><StatusBadge tone={tone(j)}>{workspaceJobOperationalLabel(j)}</StatusBadge>},
  ];
  const countFilter = (f:Filter)=>mine.filter(j=>matches(j,count(j),f)).length;
  const clear = ()=>{setSearch('');setReference('');setCustomer('');setPickup('');setDelivery('');setDate('');setVehicle('');setSelectedId(null);if(params.get('job')||params.get('customer'))router.replace(role==='admin'?'/admin/jobs?view=my-loads':'/'+role+'/loads');};
  return (
    <div className="hercules-original-surface" data-hercules-my-loads><PageContainer>
      <PageHeader
        eyebrow="Freight exchange"
        title="My Loads"
        description="Your postings and the quotes they receive. Compare, accept and award, then a booking is created for driver assignment."
        actions={<><Button variant="secondary" onClick={()=>void data.refresh()} disabled={data.loading}>Refresh</Button>{canPost&&<Button onClick={()=>router.push(postHref)}><Plus className="size-4"/>Post load</Button>}</>}
      />
      {data.error&&<Alert variant="destructive">{data.error}</Alert>}{adminError&&<Alert variant="destructive">{adminError}</Alert>}{adminMessage&&<p role="status" className="rounded-lg border p-3 text-sm">{adminMessage}</p>}
      {!data.loading&&(!jobsAvailable||!quotesAvailable)&&<Alert>Some load or quote records are unavailable or incomplete. Counts may be unavailable.</Alert>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live postings" value={jobsAvailable?String(mine.filter(j=>classifyWorkspaceJobStage(j)==='open'&&normalizedJobStatus(j)!=='draft').length):null} icon={Handshake} />
        <KpiCard label="Quotes to review" value={jobsAvailable&&quotesAvailable?String(mine.reduce((n,j)=>n+count(j),0)):null} icon={Handshake} tone="accent" />
        <KpiCard label="Awarded" value={jobsAvailable?String(countFilter("awarded")):null} icon={Truck} tone="success" to={"/"+role+"/jobs"} />
        <KpiCard label="Drafts" value={jobsAvailable?String(countFilter("draft")):null} icon={FilePen} tone="neutral" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Reference, city, customer, cargo…"
          value={filter}
          onChange={setFilter}
          filters={filters.map(f=>({...f,count:jobsAvailable&&(quotesAvailable||!["open","quoted"].includes(f.value))?countFilter(f.value):undefined}))}
        />
      <details className="border-b px-4 py-2 text-sm"><summary className="cursor-pointer font-medium text-muted-foreground">Additional filters</summary><div className="mt-2 flex flex-wrap items-end gap-2">{([{label:'Reference',value:reference,set:setReference},{label:'Pickup',value:pickup,set:setPickup},{label:'Delivery',value:delivery,set:setDelivery},...(role!=='customer'?[{label:'Vehicle',value:vehicle,set:setVehicle},{label:'Customer',value:customer,set:setCustomer}]:[])]).map(f=><label key={f.label} className="flex min-w-0 flex-col gap-1 text-xs">{f.label}<input className="h-9 rounded border bg-background px-2 text-sm" value={f.value} onChange={e=>f.set(e.target.value)}/></label>)}{role==='customer'&&<label className="flex flex-col gap-1 text-xs">Collection date<input type="date" className="h-9 rounded border bg-background px-2 text-sm" value={date} onChange={e=>setDate(e.target.value)}/></label>}<Button variant="secondary" size="sm" onClick={clear}>Clear</Button></div></details>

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
      <LoadDetailSheet load={selected} bids={selected?bidsByJob.get(selected.id)||[]:[]} quotesAvailable={quotesAvailable} onClose={()=>setSelectedId(null)} role={role} canEdit={canEdit} canPost={canPost} adminActions={selected&&adminActions?adminActions(selected.id,()=>setSelectedId(null),data.refresh):undefined}/>
    </PageContainer></div>
  );
}

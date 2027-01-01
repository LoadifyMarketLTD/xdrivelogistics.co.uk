'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Award,Truck,CalendarCheck,UserX} from 'lucide-react';
import ExchangeRegister from './exchange-register';
import KpiCard from './original/components/kpi-card';
import DataTable,{type Column} from './original/components/data-table';
import TableToolbar from './original/components/table-toolbar';
import {Button,buttonVariants} from './original/components/ui/button';
import StatusBadge from './original/components/status-badge';
import {matchesWon,uniqueRecords,wonMetrics,type WonRecord,type WonFilter} from './commercial-register-model';
import {workspaceJobOperationalLabel} from '../../../../lib/jobs/workspaceJobStage';
type RecordRow=WonRecord&{pickup_datetime?:string|null;vehicle_type?:string|null;requested_vehicle_label?:string|null;budget_amount?:string|number|null;currency?:string|null};
const filters:{id:WonFilter;label:string}[]=[{id:'all',label:'All'},{id:'awarded',label:'Awaiting allocation'},{id:'allocated',label:'Allocated'},{id:'in_progress',label:'On the road'},{id:'completed',label:'Completed'},{id:'exceptions',label:'Exceptions'}];
export default function HerculesWonWork({rows,available,loading,onRefresh,routeLabel,when,money}:{rows:RecordRow[];available:boolean;loading:boolean;onRefresh:()=>void;routeLabel:(a:string|null|undefined,b:string|null|undefined)=>string;when:(a:string|null|undefined)=>string;money:(value:unknown,currency?:string)=>string}){
 const [filter,setFilter]=useState<WonFilter>('all'),[search,setSearch]=useState(''),[page,setPage]=useState(1);
 const all=available?uniqueRecords(rows):[],metrics=wonMetrics(all,available),filtered=all.filter(row=>matchesWon(row,filter,search));
 const pages=Math.max(1,Math.ceil(filtered.length/20)),current=Math.min(page,pages);
 const select=(next:WonFilter)=>{setFilter(next);setPage(1)};
 const columns:Column<RecordRow>[]=[
   {key:'load',header:'Load',sortValue:row=>row.id,cell:row=><strong className="font-mono text-xs">{row.id.slice(0,8).toUpperCase()}</strong>},
   {key:'route',header:'Route',cell:row=><div><strong>{routeLabel(row.pickup_location,row.pickup_postcode)}</strong><p className="text-xs text-muted-foreground">to {routeLabel(row.delivery_location,row.delivery_postcode)}</p></div>},
   {key:'member',header:'Member',cell:row=><div>{row.posterName||'Marketplace member'}{row.posterMemberCode&&<p className="text-xs text-muted-foreground">ID {row.posterMemberCode}</p>}</div>},
   {key:'pickup',header:'Pickup',sortValue:row=>row.pickup_datetime??'',cell:row=>when(row.pickup_datetime)},
   {key:'vehicle',header:'Vehicle',cell:row=>row.requested_vehicle_label||row.vehicle_type?.replace(/_/g,' ')||'Not supplied'},
   {key:'budget',header:'Budget',align:'right',cell:row=>row.currency?money(row.budget_amount,row.currency):'Currency not supplied'},
   {key:'status',header:'Status',cell:row=><StatusBadge tone="neutral">{workspaceJobOperationalLabel(row)}</StatusBadge>},
   {key:'action',header:'Action',cell:row=><Link className={buttonVariants({variant:'secondary',size:'sm'})} href={'/admin/jobs/'+encodeURIComponent(row.id)}>Open Job</Link>},
 ];
 const kpi=(label:string,value:number|null,icon:typeof Award,next:WonFilter,tone:'primary'|'accent'|'success'='primary')=><button type="button" aria-pressed={filter===next} className={'rounded-xl text-left '+(filter===next?'ring-2 ring-primary':'')} onClick={()=>select(next)}><KpiCard label={label} value={value===null?null:String(value)} icon={icon} tone={tone}/></button>;
 return <ExchangeRegister title="Won Work" description="Marketplace awards to your company, from carrier award through execution. Open the existing booking to manage assignment, delivery and invoicing." actions={<Button variant="secondary" type="button" disabled={loading} onClick={onRefresh}>{loading?'Refreshing...':'Refresh'}</Button>} kpis={<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
   {kpi('Won work',metrics?.total??null,Award,'all')}{kpi('Awaiting allocation',metrics?.awarded??null,UserX,'awarded','accent')}{kpi('On the road',metrics?.live??null,Truck,'in_progress')}{kpi('Completed',metrics?.completed??null,CalendarCheck,'completed','success')}
 </div>} filters={<TableToolbar filters={filters.map(f=>({value:f.id,label:f.label}))} value={filter} onChange={select} search={search} onSearch={value=>{setSearch(value);setPage(1)}} placeholder="Search won work"><Button variant="secondary" type="button" onClick={()=>{setSearch('');select('all')}}>Clear</Button></TableToolbar>}>
 <DataTable rows={filtered} columns={columns} rowKey={row=>row.id} pageSize={20} pageIndex={current-1} onPageIndexChange={index=>setPage(index+1)} boundaryControls emptyTitle={loading?'Loading won work...':!available?'Won work unavailable. Refresh to retry.':all.length?'No awarded work matches the filters.':'No marketplace work has been awarded to this company yet.'}/>
 </ExchangeRegister>;
}
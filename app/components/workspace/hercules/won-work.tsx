'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Award,Truck,CalendarCheck,UserX} from 'lucide-react';
import ExchangeRegister from './exchange-register';
import KpiCard from './kpi-card';
import {StatusBadge} from '../WorkspaceUI';
import {matchesWon,uniqueRecords,wonMetrics,type WonRecord,type WonFilter} from './commercial-register-model';
import {workspaceJobOperationalLabel} from '../../../../lib/jobs/workspaceJobStage';
type RecordRow=WonRecord&{pickup_datetime?:string|null;vehicle_type?:string|null;requested_vehicle_label?:string|null;budget_amount?:string|number|null;currency?:string|null};
const filters:{id:WonFilter;label:string}[]=[{id:'all',label:'All'},{id:'awarded',label:'Awaiting allocation'},{id:'allocated',label:'Allocated'},{id:'in_progress',label:'On the road'},{id:'completed',label:'Completed'},{id:'exceptions',label:'Exceptions'}];
export default function HerculesWonWork({rows,available,loading,onRefresh,routeLabel,when,money}:{rows:RecordRow[];available:boolean;loading:boolean;onRefresh:()=>void;routeLabel:(a:string|null|undefined,b:string|null|undefined)=>string;when:(a:string|null|undefined)=>string;money:(value:unknown,currency?:string)=>string}){
 const [filter,setFilter]=useState<WonFilter>('all'),[search,setSearch]=useState(''),[page,setPage]=useState(1);
 const all=available?uniqueRecords(rows):[],metrics=wonMetrics(all,available),filtered=all.filter(row=>matchesWon(row,filter,search));
 const pages=Math.max(1,Math.ceil(filtered.length/20)),current=Math.min(page,pages);
 const select=(next:WonFilter)=>{setFilter(next);setPage(1)};
 return <ExchangeRegister title="Won Work" description="Marketplace awards to your company, from carrier award through execution. Open the existing booking to manage assignment, delivery and invoicing." actions={<button className="xd-exchange-button" type="button" disabled={loading} onClick={onRefresh}>{loading?'Refreshing...':'Refresh'}</button>} kpis={<div className="xd-exchange-kpis">
   <KpiCard label="Won work" value={metrics?.total??null} icon={<Award size={16}/>} onSelect={()=>select('all')} selected={filter==='all'}/>
   <KpiCard label="Awaiting allocation" value={metrics?.awarded??null} icon={<UserX size={16}/>} tone="accent" onSelect={()=>select('awarded')} selected={filter==='awarded'}/>
   <KpiCard label="On the road" value={metrics?.live??null} icon={<Truck size={16}/>} onSelect={()=>select('in_progress')} selected={filter==='in_progress'}/>
   <KpiCard label="Completed" value={metrics?.completed??null} icon={<CalendarCheck size={16}/>} tone="success" onSelect={()=>select('completed')} selected={filter==='completed'}/>
 </div>} filters={<div className="xd-exchange-toolbar"><div className="xd-exchange-tabs" role="tablist" aria-label="Won work lifecycle">{filters.map(f=><button key={f.id} type="button" role="tab" aria-selected={filter===f.id} onClick={()=>select(f.id)}>{f.label}</button>)}</div><div className="xd-exchange-search"><input aria-label="Search won work" type="search" placeholder="Load ID, route or member" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><button className="xd-exchange-button" type="button" onClick={()=>{setSearch('');select('all')}}>Clear</button></div></div>}>
  <div className="xd-exchange-scroll"><table className="xd-exchange-table" aria-label="Won work"><thead><tr>{['Load','Route','Member','Pickup','Vehicle','Budget','Status','Action'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>
  {filtered.slice((current-1)*20,current*20).map(row=><tr key={row.id}><td><strong>{row.id.slice(0,8).toUpperCase()}</strong></td><td className="xd-route">{routeLabel(row.pickup_location,row.pickup_postcode)}<small>to {routeLabel(row.delivery_location,row.delivery_postcode)}</small></td><td>{row.posterName||'Marketplace member'}{row.posterMemberCode&&<small>ID {row.posterMemberCode}</small>}</td><td>{when(row.pickup_datetime)}</td><td>{row.requested_vehicle_label||row.vehicle_type?.replace(/_/g,' ')||'Not supplied'}</td><td>{row.currency?money(row.budget_amount,row.currency):'Currency not supplied'}</td><td><StatusBadge value={workspaceJobOperationalLabel(row)}/></td><td><Link className="xd-exchange-button" href={'/admin/jobs/'+encodeURIComponent(row.id)}>Open Job</Link></td></tr>)}
  {!filtered.length&&<tr><td colSpan={8} className="xd-exchange-empty" role="status">{loading?'Loading won work...':!available?'Won work unavailable. Refresh to retry.':all.length?'No awarded work matches the filters.':'No marketplace work has been awarded to this company yet.'}</td></tr>}
  </tbody></table></div>
  {available&&<div className="xd-exchange-toolbar"><span>{filtered.length} awards - page {current} of {pages}</span><div className="xd-exchange-search"><button className="xd-exchange-button" type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</button><button className="xd-exchange-button" type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>Next</button></div></div>}
 </ExchangeRegister>
}

'use client';
// Source: Hercules src/routes/_app/availability.tsx. Weekly display uses actual
// XDrive published intervals; a missing declaration is not an unavailable driver.
import {useState} from 'react';
import Link from 'next/link';
import {Check,Minus,Truck,UserCheck,Clock3,HelpCircle,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import Panel from './original/components/panel';
import KpiCard from './original/components/kpi-card';
import TableToolbar from './original/components/table-toolbar';
import StatusBadge from './original/components/status-badge';
import {currentAvailability,declaredOnDay,weekDays,dayKey,type State} from './company-availability-model';
import type {WorkspaceDriver} from '../useCompanyWorkspaceData';
import type {ReactNode} from 'react';
import {Button,buttonVariants} from './original/components/ui/button';
import './original/hercules-source-scoped.css';
type Filter='all'|State;
const states=[{key:'busy',label:'Busy',icon:Truck,tone:'primary'},{key:'available',label:'Available',icon:UserCheck,tone:'success'},{key:'offline',label:'Offline',icon:Clock3,tone:'neutral'},{key:'unknown',label:'Not recorded',icon:HelpCircle,tone:'warning'}] as const;
export default function CompanyAvailability({drivers,ready,loading,error,refresh,liveView}:{drivers:WorkspaceDriver[];ready:boolean;loading:boolean;error:string;refresh:()=>void;liveView:ReactNode}){
 const [filter,setFilter]=useState<Filter>('all'),[search,setSearch]=useState(''),[offset,setOffset]=useState(0),[view,setView]=useState<'week'|'live'>('week');
 const today=dayKey(Date.now()),days=weekDays(Date.now(),offset),rows=ready?drivers:[],visible=rows.filter(d=>(filter==='all'||currentAvailability(d)===filter)&&[d.display_name,d.email,d.future_position].some(v=>(v??'').toLowerCase().includes(search.trim().toLowerCase())));
 const fmt=(day:string,options:Intl.DateTimeFormatOptions)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',...options});
 return <div className="hercules-original-surface" data-hercules-company-availability><PageContainer><PageHeader eyebrow="Resources" title="Driver Availability" description="Current driver status and published future availability. Planning declarations do not replace allocation and eligibility checks." actions={<><Link className={buttonVariants({variant:"secondary"})} href="/admin/fleet/future-availability">Future availability</Link><Link className={buttonVariants({variant:"default"})} href="/admin/fleet/resources">Manage drivers and vehicles</Link><Button variant="secondary" type="button" disabled={loading} onClick={refresh}><RefreshCw size={14}/>Refresh</Button></>}/>
 <div className="flex flex-wrap rounded-lg bg-muted p-1" role="group" aria-label="Availability view"><Button type="button" variant="secondary" aria-pressed={view==='week'} onClick={()=>setView('week')}>Weekly availability</Button><Button type="button" variant="secondary" aria-pressed={view==='live'} onClick={()=>setView('live')}>Live and Exchange search</Button></div>
 {view==='week'?<>{error&&<p role="alert" className="text-sm text-muted-foreground">{error}</p>}
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{states.map(s=><button type="button" key={s.key} aria-pressed={filter===s.key} className={"rounded-xl text-left "+(filter===s.key?"ring-2 ring-primary":"")} onClick={()=>setFilter(filter===s.key?'all':s.key)}><KpiCard label={s.label} value={ready?String(rows.filter(d=>currentAvailability(d)===s.key).length):null} icon={s.icon} tone={s.tone}/></button>)}</div>
 <Panel><TableToolbar value={filter} filters={[{value:'all',label:'All drivers',count:ready?rows.length:null}]} onChange={setFilter} search={search} onSearch={setSearch} placeholder="Driver, email, declared position..."><div className="flex flex-wrap items-center gap-2"><Button type="button" variant="secondary" aria-label="Previous week" onClick={()=>setOffset(o=>o-1)}><ChevronLeft size={16}/></Button><span>{fmt(days[0],{day:'numeric',month:'short'})} - {fmt(days[6],{day:'numeric',month:'short'})}</span><Button type="button" variant="secondary" aria-label="Next week" onClick={()=>setOffset(o=>o+1)}><ChevronRight size={16}/></Button><Button type="button" variant="secondary" onClick={()=>setOffset(0)}>Today</Button></div></TableToolbar>
 <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-sm"><thead className="bg-muted/60 text-xs font-medium text-muted-foreground"><tr><th className="px-4 py-2.5 text-left">Driver</th><th className="px-4 py-2.5 text-left">Now</th>{days.map(d=><th key={d} className={d===today?'text-primary':''}>{fmt(d,{weekday:'long'})}<small className="block text-xs font-normal">{fmt(d,{day:'numeric',month:'short'})}{ready?' / '+rows.filter(r=>declaredOnDay(r,d)).length+' declared':''}</small></th>)}</tr></thead><tbody className="divide-y">{visible.map(d=><tr key={d.id} className="hover:bg-muted/30"><td className="px-4 py-3"><strong>{d.display_name??d.email??'Driver'}</strong><small className="block text-xs text-muted-foreground">{d.future_position??'No published position'}</small></td><td className="px-4 py-3"><StatusBadge tone={states.find(s=>s.key===currentAvailability(d))!.tone}>{states.find(s=>s.key===currentAvailability(d))!.label}</StatusBadge></td>{days.map(day=>{const declared=declaredOnDay(d,day);return <td key={day} className="px-2 py-2 text-center"><span className={'inline-flex size-8 items-center justify-center rounded-md '+(declared?'bg-xd-deep-green/10 text-xd-deep-green':'bg-muted text-muted-foreground')+(day===today?' ring-1 ring-primary':'')} title={declared?'Published availability interval overlaps this date':'No verified declaration for this date'} aria-label={declared?'Declared availability':'No declaration'}>{declared?<Check size={16}/>:<Minus size={16}/>}</span></td>})}</tr>)}</tbody></table></div>
 {!visible.length&&<p role="status" className="p-4 text-sm text-muted-foreground">{loading?'Loading drivers...':!ready?'Driver records unavailable.': 'No drivers match this view.'}</p>}
 <div className="flex flex-wrap items-center gap-3 border-t p-3 text-xs text-muted-foreground"><span><Check size={14}/>Published interval</span><span><Minus size={14}/>No verified declaration</span><Link href="/admin/fleet/resources">Manage declarations</Link></div>
 </Panel></>:liveView}</PageContainer></div>;
}

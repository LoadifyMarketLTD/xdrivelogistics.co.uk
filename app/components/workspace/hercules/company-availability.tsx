'use client';
// Source: Hercules src/routes/_app/availability.tsx. Weekly display uses actual
// XDrive published intervals; a missing declaration is not an unavailable driver.
import {useState} from 'react';
import Link from 'next/link';
import {Check,Minus,Truck,UserCheck,Clock3,HelpCircle,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import KpiCard from './kpi-card';
import TableToolbar from './table-toolbar';
import {StatusBadge} from '../WorkspaceUI';
import {currentAvailability,declaredOnDay,weekDays,dayKey,type State} from './company-availability-model';
import type {WorkspaceDriver} from '../useCompanyWorkspaceData';
import type {ReactNode} from 'react';
import './company-availability.css';
type Filter='all'|State;
const states=[{key:'busy',label:'Busy',icon:Truck,tone:'primary'},{key:'available',label:'Available',icon:UserCheck,tone:'success'},{key:'offline',label:'Offline',icon:Clock3,tone:'neutral'},{key:'unknown',label:'Not recorded',icon:HelpCircle,tone:'warning'}] as const;
export default function CompanyAvailability({drivers,ready,loading,error,refresh,liveView}:{drivers:WorkspaceDriver[];ready:boolean;loading:boolean;error:string;refresh:()=>void;liveView:ReactNode}){
 const [filter,setFilter]=useState<Filter>('all'),[search,setSearch]=useState(''),[offset,setOffset]=useState(0),[view,setView]=useState<'week'|'live'>('week');
 const today=dayKey(Date.now()),days=weekDays(Date.now(),offset),rows=ready?drivers:[],visible=rows.filter(d=>(filter==='all'||currentAvailability(d)===filter)&&[d.display_name,d.email,d.future_position].some(v=>(v??'').toLowerCase().includes(search.trim().toLowerCase())));
 const fmt=(day:string,options:Intl.DateTimeFormatOptions)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',...options});
 return <PageContainer className="hav-page"><PageHeader eyebrow="Resources" title="Driver Availability" description="Current driver status and published future availability. Planning declarations do not replace allocation and eligibility checks." actions={<><Link className="hav-btn" href="/admin/fleet/future-availability">Future availability</Link><Link className="hav-primary" href="/admin/fleet/resources">Manage drivers and vehicles</Link><button className="hav-btn" type="button" disabled={loading} onClick={refresh}><RefreshCw size={14}/>Refresh</button></>}/>
 <div className="hav-views" role="group" aria-label="Availability view"><button type="button" aria-pressed={view==='week'} onClick={()=>setView('week')}>Weekly availability</button><button type="button" aria-pressed={view==='live'} onClick={()=>setView('live')}>Live and Exchange search</button></div>
 {view==='week'?<>{error&&<p role="alert" className="hav-message">{error}</p>}
 <div className="hav-kpis">{states.map(s=><KpiCard key={s.key} label={s.label} value={ready?rows.filter(d=>currentAvailability(d)===s.key).length:null} icon={<s.icon size={15}/>} tone={s.tone} onSelect={()=>setFilter(filter===s.key?'all':s.key)} selected={filter===s.key}/>)}</div>
 <Panel className="hav-panel"><TableToolbar value={filter} filters={[{value:'all',label:'All drivers',count:ready?rows.length:null}]} onChange={setFilter} search={search} onSearch={setSearch} placeholder="Driver, email, declared position..."><div className="hav-week"><button type="button" className="hav-btn" aria-label="Previous week" onClick={()=>setOffset(o=>o-1)}><ChevronLeft size={16}/></button><span>{fmt(days[0],{day:'numeric',month:'short'})} - {fmt(days[6],{day:'numeric',month:'short'})}</span><button type="button" className="hav-btn" aria-label="Next week" onClick={()=>setOffset(o=>o+1)}><ChevronRight size={16}/></button><button type="button" className="hav-btn" onClick={()=>setOffset(0)}>Today</button></div></TableToolbar>
 <div className="hav-table-scroll"><table className="hav-table"><thead><tr><th>Driver</th><th>Now</th>{days.map(d=><th key={d} className={d===today?'hav-today':''}>{fmt(d,{weekday:'long'})}<small>{fmt(d,{day:'numeric',month:'short'})}{ready?' / '+rows.filter(r=>declaredOnDay(r,d)).length+' declared':''}</small></th>)}</tr></thead><tbody>{visible.map(d=><tr key={d.id}><td><strong>{d.display_name??d.email??'Driver'}</strong><small>{d.future_position??'No published position'}</small></td><td><StatusBadge value={states.find(s=>s.key===currentAvailability(d))!.label} tone={currentAvailability(d)==='available'?'green':currentAvailability(d)==='busy'?'blue':'grey'}/></td>{days.map(day=>{const declared=declaredOnDay(d,day);return <td key={day}><span className={'hav-day'+(declared?' declared':'')+(day===today?' today':'')} title={declared?'Published availability interval overlaps this date':'No verified declaration for this date'} aria-label={declared?'Declared availability':'No declaration'}>{declared?<Check size={16}/>:<Minus size={16}/>}</span></td>})}</tr>)}</tbody></table></div>
 {!visible.length&&<p role="status" className="hav-empty">{loading?'Loading drivers...':!ready?'Driver records unavailable.': 'No drivers match this view.'}</p>}
 <div className="hav-legend"><span><Check size={14}/>Published interval</span><span><Minus size={14}/>No verified declaration</span><Link href="/admin/fleet/resources">Manage declarations</Link></div>
 </Panel></>:liveView}</PageContainer>;
}

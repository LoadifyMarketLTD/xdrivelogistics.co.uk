'use client';
// Company Admin replacement of source Hercules alerts.tsx. The XDrive GET
// contract supplies event statuses, not severity or persistent acknowledgement.
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,BellOff,Info,OctagonAlert,TimerReset,RefreshCw} from 'lucide-react';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import KpiCard from './kpi-card';
import TableToolbar from './table-toolbar';
import {StatusBadge} from '../WorkspaceUI';
import {getNotificationsRoute,type ActionCentreRole} from '../actionCentreConfig';
import {actionCounts,actionCategory,actionMatches,actionPriority,actionRangeRows,actionTitle,type ActionCentreEvent,type ActionFilter} from './action-centre-model';
import './company-alerts.css';
const filters:{value:ActionFilter;label:string}[]=[{value:'open',label:'Open'},{value:'failed',label:'Failed'},{value:'pending',label:'In progress'},{value:'other',label:'Other updates'},{value:'all',label:'All'}];
const time=(s:string)=>Number.isFinite(Date.parse(s))?new Date(s).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'}):'Date unavailable';
export default function HerculesCompanyAlerts({rows,role,loading,error,available,dateRange,since,onDateRange,onRefresh}:{rows:ActionCentreEvent[];role:ActionCentreRole;loading:boolean;error:string;available:boolean;dateRange:string;since:number;onDateRange:(v:string)=>void;onRefresh:()=>void}){
 const [filter,setFilter]=useState<ActionFilter>('all'),[category,setCategory]=useState('all'),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 const range=useMemo(()=>available?actionRangeRows(rows,since):[],[rows,since,available]),counts=actionCounts(range,available);
 const categories=[...new Set(range.map(actionCategory))].sort(),safe=categories.includes(category)?category:'all';
 const visible=range.filter(r=>actionMatches(r,filter,safe,search)),pages=Math.max(1,Math.ceil(visible.length/20)),current=Math.min(page,pages-1);
 const choose=(v:ActionFilter)=>{setFilter(v);setPage(0)};
 return <PageContainer className="hca-page">
 <PageHeader eyebrow="Overview" title="Operational Alerts" description="Operational alerts, prioritised actions and workspace notifications. Open a linked record to review or resolve an action." actions={<><select aria-label="Alert date range" value={dateRange} onChange={e=>{onDateRange(e.target.value);setPage(0)}}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select><button type="button" className="hca-control" disabled={loading} onClick={onRefresh}><RefreshCw size={15}/> {loading?'Refreshing...':'Refresh view'}</button></>}/>
 {error&&<p role="alert" className="hca-error">{error}</p>}
 <div className="hca-kpis"><KpiCard label="Open alerts" value={counts.open} icon={<AlertTriangle size={14}/>}/><KpiCard label="Failed" value={counts.failed} icon={<OctagonAlert size={14}/>} tone="danger"/><KpiCard label="In progress" value={counts.pending} icon={<TimerReset size={14}/>} tone="warning"/><KpiCard label="Other updates" value={counts.other} icon={<Info size={14}/>} tone="info"/></div>
 <Panel className="hca-panel">
 <TableToolbar search={search} onSearch={v=>{setSearch(v);setPage(0)}} placeholder="Search alerts..." filters={filters.map(f=>({...f,count:counts[f.value]}))} value={filter} onChange={choose}/>
 <div className="hca-categories" role="group" aria-label="Alert categories">{['all',...categories].map(c=><button key={c} type="button" aria-pressed={safe===c} onClick={()=>{setCategory(c);setPage(0)}}>{c==='all'?'All':c}</button>)}</div>
 {!available?<p className="hca-empty" role="status">{loading?'Loading alerts...':'Alert records unavailable. Totals are not confirmed.'}</p>:visible.length?<ul className="hca-list">{visible.slice(current*20,(current+1)*20).map(r=>{const priority=actionPriority(r.status),Icon=priority==='high'?OctagonAlert:priority==='medium'?AlertTriangle:Info;return <li key={r.id}><span className={'hca-icon '+priority}><Icon size={20}/></span><div className="hca-copy"><div><strong>{actionTitle(r)}</strong><StatusBadge value={r.status} tone={priority==='high'?'red':priority==='medium'?'orange':'grey'}/><span className="hca-category">{actionCategory(r)}</span></div><p>{r.source==='operational'?'Current operational action derived from XDrive data':'Workspace notification'}</p><small>{time(r.created_at)}{r.event_id?' · '+r.event_id.slice(0,8).toUpperCase():''}</small></div><Link href={r.cta_href||getNotificationsRoute(role)} className="hca-control">Open details</Link></li>})}</ul>:<div className="hca-empty" role="status"><BellOff size={26}/><strong>No alerts match this view</strong></div>}
 {available&&pages>1&&<nav className="hca-pagination" aria-label="Pagination"><span>{current*20+1}–{Math.min((current+1)*20,visible.length)} of {visible.length}</span><button className="hca-control" disabled={!current} onClick={()=>setPage(current-1)}>Previous</button><button className="hca-control" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>Next</button></nav>}
 </Panel></PageContainer>;
}

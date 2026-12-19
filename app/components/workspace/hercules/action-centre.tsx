'use client';
// Structural adaptation of Hercules src/routes/_app/alerts.tsx. Operational status,
// permissions and CTA remain supplied by the existing XDrive API, not demo actions.
import { useMemo,useState } from 'react';
import Link from 'next/link';
import { AlertTriangle,BellOff,Info,OctagonAlert,TimerReset } from 'lucide-react';
import { DateRangeSelector,StatusBadge,AlertBanner } from '../WorkspaceUI';
import { getNotificationsRoute,type ActionCentreRole } from '../actionCentreConfig';
import PageContainer from './page-container';
import PageHeader from './page-header';
import KpiCard from './kpi-card';
import Panel from './panel';
import { actionCounts,actionCategory,actionMatches,actionPriority,actionRangeRows,actionTitle,type ActionCentreEvent,type ActionFilter } from './action-centre-model';
import './role-dashboards.css';
import './action-centre.css';
const filters:{value:ActionFilter;label:string}[]=[{value:'open',label:'Open'},{value:'failed',label:'Failed'},{value:'pending',label:'In progress'},{value:'other',label:'Other updates'},{value:'all',label:'All actions'}];
const time=(value:string)=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'}):'Date unavailable';
export default function HerculesActionCentre({rows,role,loading,error,available,dateRange,since,onDateRange,onRefresh}:{
  rows:ActionCentreEvent[];role:ActionCentreRole;loading:boolean;error:string;available:boolean;dateRange:string;since:number;
  onDateRange:(value:string)=>void;onRefresh:()=>void;
}){
  const [filter,setFilter]=useState<ActionFilter>('all'),[category,setCategory]=useState('all'),[search,setSearch]=useState(''),[page,setPage]=useState(1);
  const range=useMemo(()=>available?actionRangeRows(rows,since):[],[rows,since,available]);
  const counts=actionCounts(range,available);
  const categories=useMemo(()=>Array.from(new Set(range.map(actionCategory))).sort(),[range]);
  const safeCategory=categories.includes(category)?category:'all';
  const visibleRows=useMemo(()=>range.filter(row=>actionMatches(row,filter,safeCategory,search)),[range,filter,safeCategory,search]);
  const pages=Math.max(1,Math.ceil(visibleRows.length/20)),safePage=Math.min(page,pages);
  const choose=(value:ActionFilter)=>{setFilter(value);setPage(1)};
  return <PageContainer className="hercules-role-dashboard hercules-action-centre">
    <PageHeader eyebrow="Overview" title="Action Centre" description="Operational alerts, prioritised actions and workspace notifications. Review the linked commercial record to take action." actions={<><DateRangeSelector value={dateRange} onChange={value=>{onDateRange(value);setPage(1)}} options={[{value:'24h',label:'Last 24h'},{value:'7d',label:'Last 7 days'},{value:'30d',label:'Last 30 days'}]}/><button type="button" className="hercules-role-action" disabled={loading} onClick={onRefresh}>{loading?'Refreshing...':'Refresh view'}</button></>}/>
    {error&&<AlertBanner tone="danger">{error}</AlertBanner>}
    <div className="hercules-role-kpis hercules-driver-kpis">
      <KpiCard label="Open actions" value={counts.open} icon={<AlertTriangle size={16}/>} onSelect={()=>choose('open')} selected={filter==='open'}/>
      <KpiCard label="Failed" value={counts.failed} icon={<OctagonAlert size={16}/>} tone="danger" hint="Requires retry" onSelect={()=>choose('failed')} selected={filter==='failed'}/>
      <KpiCard label="In progress" value={counts.pending} icon={<TimerReset size={16}/>} tone="warning" onSelect={()=>choose('pending')} selected={filter==='pending'}/>
      <KpiCard label="Other updates" value={counts.other} icon={<Info size={16}/>} tone="info" onSelect={()=>choose('other')} selected={filter==='other'}/>
    </div>
    <Panel>
      <div className="hercules-alert-toolbar"><div role="group" aria-label="Filter actions">{filters.map(f=><button className="hercules-role-action" type="button" key={f.value} aria-pressed={filter===f.value} onClick={()=>choose(f.value)}>{f.label}{counts[f.value]!==null?' ('+counts[f.value]+')':''}</button>)}</div><input type="search" aria-label="Search actions" placeholder="Search actions..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>
      <div className="hercules-alert-categories" role="group" aria-label="Action categories">{['all',...categories].map(c=><button type="button" key={c} className="hercules-role-action" aria-pressed={safeCategory===c} onClick={()=>{setCategory(c);setPage(1)}}>{c==='all'?'All categories':c}</button>)}</div>
      {!available?<div className="hercules-role-empty" role="status">{loading?'Loading actions...':'Action data unavailable. Totals are not confirmed.'}</div>:!visibleRows.length?<div className="hercules-alert-empty" role="status"><BellOff size={26}/><strong>No actions in this view</strong><span>There are no matching actions.</span></div>:<ul className="hercules-alert-list">{visibleRows.slice((safePage-1)*20,safePage*20).map(row=>{
        const priority=actionPriority(row.status),Icon=priority==='high'?OctagonAlert:priority==='medium'?AlertTriangle:Info;
        return <li key={row.id}><span className={'hercules-alert-icon hercules-alert-'+priority}><Icon size={20}/></span><div className="hercules-alert-content"><div><strong>{actionTitle(row)}</strong><StatusBadge value={row.status} tone={priority==='high'?'red':priority==='medium'?'orange':'grey'}/><span className="hercules-alert-category">{actionCategory(row)}</span></div><p>{row.source==='operational'?'Current operational action derived from XDrive data':'Workspace notification'}</p><small>{time(row.created_at)} · {row.event_id?.slice(0,8).toUpperCase()||row.id.slice(0,8).toUpperCase()}{priority==='high'?' · Requires retry':''}</small></div><Link className="hercules-role-action" href={row.cta_href||getNotificationsRoute(role)}>Open details</Link></li>
      })}</ul>}
      {available&&<div className="hercules-alert-pagination"><span>{visibleRows.length?((safePage-1)*20+1):0}-{Math.min(safePage*20,visibleRows.length)} of {visibleRows.length} loaded actions</span><button type="button" className="hercules-role-action" disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><button type="button" className="hercules-role-action" disabled={safePage>=pages} onClick={()=>setPage(safePage+1)}>Next</button></div>}
    </Panel>
  </PageContainer>
}

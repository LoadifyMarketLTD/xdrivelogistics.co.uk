'use client';

// Original Hercules owner-driver dashboard hierarchy, bound to XDrive's
// authenticated driver datasets and commercial summary. No demo assumptions.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { CalendarCheck, ClipboardList, Gauge, PackageSearch, PoundSterling, Radio, Star, Truck } from 'lucide-react';
import KpiCard from './kpi-card';
import PageContainer from './page-container';
import PageHeader from './page-header';
import Panel from './panel';
import { StatusBadge } from '../WorkspaceUI';
import type { WorkspaceJob, WorkspaceBid } from '../useCompanyWorkspaceData';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import './role-dashboards.css';

type CommercialSummary = {
  recordedGrossMargin: number; subcontractSpend: number;
  accountsPayable: {received: number; dueForPayment: number; awaitingPayment: number; totalGross: number};
  bookingsSubcontracted: number;
  feedback90Days: {received: number; given: number; receivedRatingAverage: number | null};
};
type Props = {
  jobs: WorkspaceJob[]; activeJobs: WorkspaceJob[]; upcomingJobs: WorkspaceJob[]; latestBookings: WorkspaceJob[];
  bids: WorkspaceBid[]; jobsKnown: boolean; bidsKnown: boolean; loading: boolean; refresh: () => void;
  summary: CommercialSummary | null; summaryLoading: boolean; commercialControls: ReactNode; alerts: ReactNode;
  availability: string; futurePosition: string | null; futurePositionDate: string | null; vehicle: string;
  memberNames: Record<string,string>;
};
const labelMoney = (amount: number | null | undefined, currency = 'GBP') => {
  if (amount == null || !Number.isFinite(amount)) return 'Unavailable';
  try { return new Intl.NumberFormat('en-GB', {style:'currency',currency}).format(amount); } catch {return 'Unavailable';}
};
const dateLabel = (value: string | null | undefined) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString('en-GB', {timeZone:'Europe/London', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
};
const jobRoute = (job: WorkspaceJob) => (job.pickup_location || job.pickup_postcode || 'Collection') + ' → ' + (job.delivery_location || job.delivery_postcode || 'Delivery');
const panelLink = (href: string, text: string) => <Link className="hercules-role-link" href={href}>{text}</Link>;
function weekKey(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);
  const part = (type: string) => parts.find(p => p.type === type)?.value || '';
  const date = new Date(part('year')+'-'+part('month')+'-'+part('day')+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  return date.toISOString().slice(0,10);
}

export default function OwnerDriverDashboard(p: Props) {
  const live = p.bids.filter(q=>q.status==='submitted');
  const decided = p.bids.filter(q=>q.status==='accepted'||q.status==='rejected');
  const won = decided.filter(q=>q.status==='accepted');
  const active = [...p.activeJobs, ...p.upcomingJobs].filter((job,i,all)=>all.findIndex(x=>x.id===job.id)===i);
  const jobsById = new Map(p.jobs.map(job=>[job.id,job]));
  const week=weekKey(new Date());
  const collections=active.filter(job=>job.pickup_datetime && Number.isFinite(new Date(job.pickup_datetime).getTime()) && weekKey(new Date(job.pickup_datetime))===week).length;
  const podDue=p.jobs.filter(job=>classifyWorkspaceJobStage(job)==='completed' && job.pod_required===true && job.pod_generated===false).length;
  const summaryValue=(v: number | string | null | undefined) => p.summaryLoading?'Loading…':v??'Unavailable';
  const rating=p.summary?.feedback90Days.receivedRatingAverage;
  return <PageContainer className="hercules-role-dashboard">
    <PageHeader eyebrow="Owner Driver workspace" title="Owner Driver Dashboard" description="Commercial and operational overview of your transport business." actions={<button type="button" className="hercules-role-action" onClick={p.refresh} disabled={p.loading}>Refresh</button>}/>
    <div className="hercules-role-kpis">
      <KpiCard label="Matching loads" value={null} icon={<PackageSearch size={16}/>} to="/driver/loads" hint="Use the authorised marketplace to find loads"/>
      <KpiCard label="Live quotes" value={p.bidsKnown?live.length:null} icon={<ClipboardList size={16}/>} tone="warning" to="/driver/quotes"/>
      <KpiCard label="Win rate" value={p.bidsKnown&&decided.length?Math.round(won.length/decided.length*100)+'%':null} icon={<Star size={16}/>} tone="success" to="/driver/quotes" hint={p.bidsKnown?won.length+' won of '+decided.length+' decided':undefined}/>
      <KpiCard label="Active jobs" value={p.jobsKnown?active.length:null} icon={<Truck size={16}/>} to="/driver/jobs"/>
      <KpiCard label="Unpaid invoices" value={null} icon={<PoundSterling size={16}/>} tone="danger" to="/driver/finance" hint="Open finance for the verified ledger"/>
      <KpiCard label="Rating" value={rating!=null?rating.toFixed(1):null} icon={<Star size={16}/>} tone="accent" hint="Feedback, last 90 days"/>
    </div>
    <div className="hercules-operations-primary">
      <Panel title="Loads near you" description="Find collections matching your vehicle" actions={panelLink('/driver/loads','Find loads')}>
        <p className="hercules-role-empty">Nearby load matches are not supplied by this dashboard. Use the live freight exchange.</p>
        <div className="hercules-role-links">{panelLink('/driver/loads','Find loads')}{panelLink('/driver/nearby',"Who's nearby")}{panelLink('/driver/returns','Return journeys')}</div>
      </Panel>
      <Panel title="My position" description="Recorded driver and vehicle information" bodyClassName="p-4 space-y-3">
        <p>Live GPS position unavailable here. <StatusBadge value={p.availability}/></p>
        {p.futurePosition&&<div><strong>Planned position: {p.futurePosition}</strong><p className="text-sm">Planned for {dateLabel(p.futurePositionDate)}</p></div>}
        <div className="grid grid-cols-2 gap-2"><div className="rounded-lg border p-3"><p>Vehicle</p><strong>{p.vehicle}</strong></div><div className="rounded-lg border p-3"><p>Hours today</p><strong>Unavailable</strong></div></div>
        <Link href="/driver/availability" className="hercules-role-link inline-flex items-center gap-2"><Radio size={16}/>Update availability</Link>
      </Panel>
    </div>
    <div className="hercules-shipper-grid">
      <Panel title="My jobs" description="Active and upcoming bookings" actions={panelLink('/driver/jobs','All jobs')}>
        {active.length?active.slice(0,6).map(job=><div className="hercules-role-row" key={job.id}><Link className="hercules-role-row-button" href={'/driver/jobs/'+encodeURIComponent(job.id)}><strong>{jobRoute(job)}</strong><small>{job.booking_reference??job.id} · {dateLabel(job.pickup_datetime)}</small></Link><StatusBadge value={workspaceJobOperationalLabel(job)}/></div>):<p className="hercules-role-empty">{p.jobsKnown?'No active jobs.':'Assignment data unavailable or incomplete.'}</p>}
      </Panel>
      <Panel title="Submitted quotes" description="Your latest recorded quotes" actions={panelLink('/driver/quotes','All quotes')}>
        {!p.bidsKnown?<p className="hercules-role-empty">Quote dataset unavailable or incomplete.</p>:p.bids.length?[...p.bids].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,6).map(quote=>{const job=jobsById.get(quote.job_id);return <div className="hercules-role-row" key={quote.id}><Link className="hercules-role-row-button" href="/driver/quotes"><strong>{job?jobRoute(job):'Marketplace load'}</strong><small>{dateLabel(quote.created_at)}</small></Link><strong>{quote.currency?labelMoney(quote.amount,quote.currency):labelMoney(quote.bid_price_gbp)}</strong><StatusBadge value={quote.status}/></div>}):<p className="hercules-role-empty">No submitted quotes recorded.</p>}
      </Panel>
    </div>
    <div className="hercules-operations-primary">
      <Panel title="Alerts" actions={panelLink('/driver/action-centre','View all')} description="Workspace and data status">{p.alerts}<div className="hercules-role-links">{panelLink('/driver/notifications','Notifications')}{panelLink('/driver/documents','Documents')}</div></Panel>
      <Panel title="This week" bodyClassName="grid grid-cols-2 gap-px bg-border">
        {([{label:'Collections booked',value:p.jobsKnown?collections:null,icon:CalendarCheck},{label:'Delivered (14d)',value:null,icon:Truck},{label:'POD to complete',value:p.jobsKnown?podDue:null,icon:ClipboardList},{label:'Utilisation',value:null,icon:Gauge}]).map(item=><div key={item.label} className="flex flex-col gap-2 bg-card p-4"><item.icon size={16}/><strong className="text-xl">{item.value??'Unavailable'}</strong><span className="text-sm">{item.label}</span></div>)}
      </Panel>
    </div>
    <Panel title="Reports & statistics" description="Verified commercial summary for the selected period" actions={p.commercialControls} bodyClassName="p-4">
      <div className="grid gap-3 sm:grid-cols-2"><KpiCard label="Gross margin" value={summaryValue(p.summary?labelMoney(p.summary.recordedGrossMargin):null)} icon={<PoundSterling size={16}/>} to="/driver/finance"/><KpiCard label="Sub-contract spend" value={summaryValue(p.summary?labelMoney(p.summary.subcontractSpend):null)} icon={<PoundSterling size={16}/>} to="/driver/finance"/></div>
    </Panel>
    <div className="hercules-shipper-grid">
      <Panel title="Accounts payable" actions={panelLink('/driver/finance?view=payables','Open ledger')}>
        {([['Latest invoices received',p.summary?.accountsPayable.received],['Due for payment',p.summary?.accountsPayable.dueForPayment],['Awaiting payment',p.summary?.accountsPayable.awaitingPayment],['Selected period total',p.summary?labelMoney(p.summary.accountsPayable.totalGross):null]] as const).map(([label,value])=><Link className="hercules-role-row" href="/driver/finance?view=payables" key={label}><span>{label}</span><strong>{summaryValue(value)}</strong></Link>)}
      </Panel>
      <Panel title="Reports" actions={panelLink('/driver/reports','View reports')}>
        {([['Bookings received (assigned)',p.jobsKnown?p.jobs.length:null,'/driver/history'],['Bookings sub-contracted',p.summary?.bookingsSubcontracted,'/driver/finance'],['Won / assigned work',p.jobsKnown?p.jobs.length:null,'/driver/jobs'],['Return journeys','View register','/driver/returns']] as const).map(([label,value,href])=><Link className="hercules-role-row" href={href} key={label}><span>{label}</span><strong>{value??'Unavailable'}</strong></Link>)}
        <div className="hercules-role-row"><span>Feedback received (90 days)</span><strong>{summaryValue(p.summary?.feedback90Days.received)}</strong></div>
        <div className="hercules-role-row"><span>Feedback given (90 days)</span><strong>{summaryValue(p.summary?.feedback90Days.given)}</strong></div>
      </Panel>
    </div>
    <Panel title="Latest bookings" description="Latest booked work and proof-of-delivery actions" actions={panelLink('/driver/history','View all')}>
      {p.latestBookings.length?p.latestBookings.map(job=><div className="hercules-role-row" key={job.id}><div className="min-w-0"><strong>{jobRoute(job)}</strong><small>{dateLabel(job.pickup_datetime)} · {job.vehicle_type??'Vehicle not recorded'} · {p.memberNames[job.id]??job.client_name??'Member not supplied'}</small></div><StatusBadge value={workspaceJobOperationalLabel(job)}/>{panelLink('/driver/jobs/'+encodeURIComponent(job.id),classifyWorkspaceJobStage(job)==='completed'?'POD':'Open job')}</div>):<p className="hercules-role-empty">{p.jobsKnown?'No bookings yet.':'Booking data unavailable or incomplete.'}</p>}
    </Panel>
  </PageContainer>;
}

import { deriveCompanyOperationalOverview, companyJobReference } from '../../../companyOperationalOverview';
import { unavailable, money } from '../../../AdminDashboardShared';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../../../../lib/jobs/workspaceJobStage';
import { toCanonicalInvoiceDisplayStatus } from '../../../../../../lib/invoiceStatus';
import { companyPipeline, revenueTrend, insuranceActions, type Agreement, type CompanyInsuranceDocument } from '../../company-metrics';
import type { WorkspaceDataState, WorkspaceDatasetKey, WorkspaceJob } from '../../../useCompanyWorkspaceData';
import type { DashboardJob } from '../components/job-list';
import type { DashboardAlert } from '../components/alert-item';
import type { Tone } from '../lib/status';
import { formatNumber, formatPct, plural } from '../lib/format';

function jobTone(job:WorkspaceJob):Tone {
  switch(classifyWorkspaceJobStage(job)){
    case 'completed': return 'success';
    case 'in_progress': return 'primary';
    case 'allocated': return 'info';
    case 'awarded': return 'accent';
    case 'cancelled': return 'danger';
    default: return 'neutral';
  }
}
/** No fabricated ETA, stops, alerts or values. Only authenticated XDrive datasets. */
export function adaptCompanyDashboard(data:WorkspaceDataState,agreements:{data:Agreement[]|null;loading:boolean},documents:CompanyInsuranceDocument[]|null) {
  const overview=deriveCompanyOperationalOverview(data);
  const stages=companyPipeline(data.jobs,data.companyId);
  const ready=(keys:WorkspaceDatasetKey[])=>!data.loading&&!!data.companyId&&!unavailable(data,keys);
  const count=(keys:WorkspaceDatasetKey[],n:number)=>ready(keys)?n:null;
  const metric=(keys:WorkspaceDatasetKey[],n:number)=>ready(keys)?formatNumber(n):null;
  const quotes=[...new Map(data.bids.filter(b=>b.company_id===data.companyId).map(b=>[b.id,b])).values()];
  const won=quotes.filter(b=>b.status==='accepted').length;
  const decided=quotes.filter(b=>['accepted','declined','rejected'].includes(b.status)).length;
  const overdue=overview.receivables.filter(i=>toCanonicalInvoiceDisplayStatus(i.status,i.due_date,i.payment_status)==='Overdue');
  const total=(rows:typeof overdue)=>ready(['invoices'])&&rows.every(i=>typeof i.amount==='number'&&Number.isFinite(i.amount)&&i.currency==='GBP')
    ? money([...new Map(rows.map(i=>[i.id,i])).values()].reduce((s,i)=>s+(i.amount??0),0)):null;
  const trend=ready(['jobs'])?revenueTrend(data.jobs,data.companyId,agreements.data):null;
  const compliance=ready(['vehicles','vehicleDocuments'])?insuranceActions(data.companyId,data.vehicles,data.vehicleDocuments,documents):null;
  const pipeline=[
    {label:'Live quotes',value:count(['bids'],quotes.filter(b=>['submitted','viewed','shortlisted'].includes(b.status)).length),to:'/admin/quotes'},
    {label:'Awaiting driver',value:count(['jobs'],stages.waiting.length+stages.pendingAcceptance.length),to:'/admin/fleet/assignments'},
    {label:'Driver confirmed',value:count(['jobs'],stages.confirmed.length),to:'/admin/diary'},
    {label:'On the road',value:count(['jobs'],stages.live.length),to:'/admin/freight-vision'},
    {label:'POD outstanding',value:count(['jobs'],overview.pod.length),to:'/admin/pod'},
    {label:'Unpaid invoices',value:count(['invoices'],overview.receivables.length),to:'/admin/invoices'},
  ];
  const active:DashboardJob[]=ready(['jobs'])?stages.active.map(j=>({
    id:j.id, reference:companyJobReference(j),statusLabel:workspaceJobOperationalLabel(j),tone:jobTone(j),
    origin:j.pickup_location||j.pickup_postcode||'Collection not set',destination:j.delivery_location||j.delivery_postcode||'Delivery not set',
    collectionAt:j.pickup_datetime,driverName:j.assigned_driver_id?(data.drivers.find(d=>d.id===j.assigned_driver_id)?.display_name||'Assigned driver'):null,
    etaAt:null,dropCount:null
  })):[];
  const reminder=(j:WorkspaceJob,prefix:string,title:string,severity:DashboardAlert['severity']):DashboardAlert=>({
    id:prefix+j.id,title,detail:companyJobReference(j),jobId:j.id,severity,at:null
  });
  const jobAlerts=ready(['jobs'])?[
    ...stages.waiting.map(j=>reminder(j,'allocation-','Awaiting driver','warning')),
    ...stages.pendingAcceptance.map(j=>reminder(j,'acceptance-','Driver acceptance required','warning')),
    ...overview.overdue.map(j=>reminder(j,'late-','Overdue delivery','critical')),
    ...overview.pod.map(j=>reminder(j,'pod-','POD outstanding','warning')),
  ]:[];
  const complianceAlerts:DashboardAlert[]=(compliance?.actions??[]).map(a=>({id:a.key,title:a.label,detail:'Compliance action',severity:'warning',at:null,href:a.href}));
  const complete=ready(['jobs'])&&!!compliance&&compliance.cargoRecorded;
  const selectableJobs=ready(['jobs'])?[...new Map([...stages.active,...overview.overdue,...overview.pod].map(j=>[j.id,j])).values()]:[];
  return {
    k:{
      quoteWinRate:ready(['bids'])&&decided?formatPct(won/decided*100):null,quoteHint:ready(['bids'])?won+' won':undefined,
      activeCount:metric(['jobs'],stages.active.length),delayHint:ready(['jobs'])?overview.overdue.length+' delayed':undefined,
      needDriver:metric(['jobs'],stages.waiting.length),needDriverHint:ready(['jobs'])&&stages.pendingAcceptance.length?stages.pendingAcceptance.length+' awaiting acceptance':undefined,
      receivables:total(overview.receivables),overdue:total(overdue),overdueHint:ready(['invoices'])?plural(overdue.length,'invoice'):undefined,
      compliance:compliance?.cargoRecorded?formatNumber(compliance.actions.length):null,
      complianceHint:compliance&&!compliance.cargoRecorded?compliance.actions.length+' known actions; cargo unverified':undefined,
      jobsReady:ready(['jobs']),jobsUnavailable:data.loading?'Loading jobs.':'Records unavailable',active
    },
    a:{weeks:trend?trend.map(w=>({week:w.week,valuePence:Math.round(w.revenue*100),jobs:w.jobs})):null,valueLabel:'Revenue earned',unavailable:data.loading||agreements.loading?'Loading verified revenue.':'Revenue unavailable: complete GBP net agreements and collection dates are required.'},
    pipeline,alerts:{rows:[...jobAlerts.slice(0,6-Math.min(2,complianceAlerts.length)),...complianceAlerts.slice(0,2)],complete,description:complete?plural(jobAlerts.length+complianceAlerts.length,'open alert'):'Available operational alerts'},
    selectableJobs
  };
}
export type CompanyDashboardModel=ReturnType<typeof adaptCompanyDashboard>;
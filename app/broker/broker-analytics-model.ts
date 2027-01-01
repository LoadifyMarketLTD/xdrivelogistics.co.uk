import type { WorkspaceDataState, WorkspaceJob } from '../components/workspace/useCompanyWorkspaceData';
import type { AnalyticsData, LaneStat } from '../components/workspace/hercules/original/adapters/analytics-ops';
import { classifyWorkspaceJobStage, normalizedJobStatus } from '../../lib/jobs/workspaceJobStage';

const DAY=86400000,WEEK=7*DAY;
const weekStart=(ms:number)=>{const d=new Date(ms);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-((d.getUTCDay()+6)%7)*DAY;};
/** Shipper analytics uses owned jobs, never a fictitious carrier execution role.
 * Actual net agreements and stop completion times are not supplied by the
 * broker reporting feed: leave the corresponding original values unavailable. */
export function adaptBrokerAnalytics(data:WorkspaceDataState,now=Date.now(),count=4):AnalyticsData {
  const first=weekStart(now)-(count-1)*WEEK,end=first+count*WEEK;
  const company=data.companyId,dataset=data.datasets.jobs;
  const own=company?[...new Map(data.jobs.filter(j=>j.company_id===company).map(j=>[j.id,j])).values()]:[];
  const allCompleted=own.filter(j=>classifyWorkspaceJobStage(j)==='completed');
  const known=!!company&&!data.loading&&dataset.availability==='available'&&!dataset.partialData&&!dataset.limitedData&&!dataset.queryErrors.length&&allCompleted.every(j=>Number.isFinite(Date.parse(j.pickup_datetime??'')));
  const inWindow=(date:string|null|undefined,start=first,finish=end)=>Date.parse(date??'')>=start&&Date.parse(date??'')<finish;
  const done=known?allCompleted.filter(j=>inWindow(j.pickup_datetime)):[];
  const posted=own.filter(j=>normalizedJobStatus(j)!=='draft');
  const loadsKnown=known&&posted.every(j=>Number.isFinite(Date.parse(j.created_at??'')));
  const weeks=Array.from({length:count},(_,i)=>{
    const start=first+i*WEEK,finish=start+WEEK;
    return {week:new Date(start).toISOString(),jobs:done.filter(j=>inWindow(j.pickup_datetime,start,finish)).length,loadsPosted:loadsKnown?posted.filter(j=>inWindow(j.created_at,start,finish)).length:null,valuePence:null,onTimePct:null,quoteWinPct:null};
  });
  const group=(key:(j:WorkspaceJob)=>string)=>{
    const grouped=new Map<string,WorkspaceJob[]>();for(const job of done){const value=key(job);grouped.set(value,[...(grouped.get(value)??[]),job]);}
    return [...grouped].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
  };
  return {known,perspective:'broker',valueLabel:'Verified agreement value',showMoney:true,weeks,
    totals:{valuePence:null,jobs:done.length,onTimePct:null,quoteWinPct:null,loadsPosted:loadsKnown?posted.filter(j=>inWindow(j.created_at)).length:null,unpricedJobs:done.length},
    lanes:group(j=>(j.pickup_location||j.pickup_postcode||'Not supplied')+' to '+(j.delivery_location||j.delivery_postcode||'Not supplied')).map(([lane,jobs]):LaneStat=>({lane,jobs:jobs.length,valuePence:null,avgRatePerMilePence:null,onTimePct:null})),
    counterpartyLabel:'Customers',counterparties:group(j=>j.client_name||'Not supplied').map(([name,jobs])=>({name,jobs:jobs.length,valuePence:null})),vehicleMix:group(j=>j.vehicle_type||'Not supplied').map(([type,jobs])=>({type,jobs:jobs.length,valuePence:null}))};
}
import type {WorkspaceDataState,WorkspaceJob} from '../../../useCompanyWorkspaceData';
import type {Agreement} from '../../company-metrics';
import {isCompanyExecutionJob,classifyWorkspaceJobStage,normalizedJobStatus} from '../../../../../../lib/jobs/workspaceJobStage';

const DAY=86400000,WEEK=7*DAY;
const weekStart=(ms:number)=>{const d=new Date(ms);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-((d.getUTCDay()+6)%7)*DAY;};
export const analyticsReady=(data:WorkspaceDataState,key:'jobs'|'bids')=>{const d=data.datasets[key];return !!data.companyId&&!data.loading&&d.availability==='available'&&!d.partialData&&!d.limitedData&&!d.queryErrors.length;};
export type AnalyticsStop={job_id:string;stop_type:string;status:string;window_end:string|null;completed_at:string|null};
export type LaneStat={lane:string;jobs:number;valuePence:number|null;avgRatePerMilePence:number|null;onTimePct:number|null};
export function analyticsWindow(data:WorkspaceDataState,now=Date.now(),count=4){
 const first=weekStart(now)-(count-1)*WEEK,end=first+count*WEEK;
 const completed=[...new Map(data.jobs.filter(j=>isCompanyExecutionJob(j,data.companyId)&&classifyWorkspaceJobStage(j)==='completed').map(j=>[j.id,j])).values()];
 const known=analyticsReady(data,'jobs')&&!completed.some(j=>!Number.isFinite(Date.parse(j.pickup_datetime??'')));
 const inRange=(iso:string|null|undefined)=>{const t=Date.parse(iso??'');return t>=first&&t<end;};
 return {known,first,end,completed:known?completed.filter(j=>inRange(j.pickup_datetime)):[],inRange};
}
export function adaptAnalytics(data:WorkspaceDataState,agreements:Agreement[]|null,stops:AnalyticsStop[]|null,now=Date.now(),count=4){
 const w=analyticsWindow(data,now,count),company=data.companyId,done=w.completed;
 const price=(j:WorkspaceJob):number|null=>{
  if(!agreements)return null;
  const rows=agreements.filter(a=>a.job_id===j.id&&a.supplier_company_id===company&&a.agreement_status==='accepted');
  const a=rows[0];return a&&rows.every(x=>x.id===a.id&&x.agreed_amount===a.agreed_amount&&x.currency===a.currency)&&a.currency==='GBP'&&typeof a.agreed_amount==='number'&&Number.isFinite(a.agreed_amount)&&a.agreed_amount>=0?Math.round(a.agreed_amount*100):null;
 };
 const sum=(jobs:WorkspaceJob[])=>!w.known||agreements===null||jobs.some(j=>price(j)===null)?null:jobs.reduce((n,j)=>n+price(j)!,0);
 const onTime=(jobs:WorkspaceJob[])=>{
  if(!stops||!jobs.length)return null;
  const all=jobs.flatMap(j=>stops.filter(s=>s.job_id===j.id&&s.stop_type==='delivery'));
  if(jobs.some(j=>!all.some(s=>s.job_id===j.id))||all.some(s=>!['completed','skipped','cancelled'].includes(s.status)))return null;
  const resolved=all.filter(s=>s.status!=='cancelled');
  if(!resolved.length||resolved.some(s=>s.status==='completed'&&(!Number.isFinite(Date.parse(s.completed_at??''))||!Number.isFinite(Date.parse(s.window_end??'')))))return null;
  return resolved.filter(s=>s.status==='completed'&&Date.parse(s.completed_at!)<=Date.parse(s.window_end!)).length/resolved.length*100;
 };
 const bids=analyticsReady(data,'bids')?[...new Map(data.bids.filter(b=>b.company_id===company).map(b=>[b.id,b])).values()]:null;
 const ownLoads=w.known?[...new Map(data.jobs.filter(j=>j.company_id===company&&normalizedJobStatus(j)!=='draft').map(j=>[j.id,j])).values()]:[];
 const win=(from:number,end:number)=>{if(!bids||bids.some(b=>!Number.isFinite(Date.parse(b.created_at))))return null;const decided=bids.filter(b=>['accepted','declined','rejected'].includes(b.status)&&Date.parse(b.created_at)>=from&&Date.parse(b.created_at)<end);return decided.length?decided.filter(b=>b.status==='accepted').length/decided.length*100:null;};
 const loadsKnown=w.known&&!ownLoads.some(j=>!Number.isFinite(Date.parse(j.created_at)));
 const weeks=Array.from({length:count},(_,i)=>{const from=w.first+i*WEEK,end=from+WEEK,within=(iso:string|null|undefined)=>Date.parse(iso??'')>=from&&Date.parse(iso??'')<end;const jobs=done.filter(j=>within(j.pickup_datetime));return {week:new Date(from).toISOString(),jobs:jobs.length,loadsPosted:loadsKnown?ownLoads.filter(j=>within(j.created_at)).length:null,valuePence:sum(jobs),onTimePct:onTime(jobs),quoteWinPct:win(from,end)};});
 const group=(key:(j:WorkspaceJob)=>string)=>{const m=new Map<string,WorkspaceJob[]>();for(const j of done)m.set(key(j),[...(m.get(key(j))??[]),j]);return [...m.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));};
 return {known:w.known,perspective:'carrier' as 'carrier'|'customer'|'broker'|'platform',valueLabel:'Revenue earned',showMoney:true,weeks,totals:{valuePence:sum(done),jobs:done.length,onTimePct:onTime(done),quoteWinPct:win(w.first,w.end),loadsPosted:loadsKnown?ownLoads.filter(j=>w.inRange(j.created_at)).length:null,unpricedJobs:done.filter(j=>price(j)===null).length},lanes:group(j=>(j.pickup_location||j.pickup_postcode||'Not supplied')+' ? '+(j.delivery_location||j.delivery_postcode||'Not supplied')).map(([lane,jobs]):LaneStat=>({lane,jobs:jobs.length,valuePence:sum(jobs),avgRatePerMilePence:null,onTimePct:onTime(jobs)})),counterpartyLabel:'Customers',counterparties:group(j=>j.client_name||'Not supplied').map(([name,jobs])=>({name,jobs:jobs.length,valuePence:sum(jobs)})),vehicleMix:group(j=>j.vehicle_type||'Not supplied').map(([type,jobs])=>({type,jobs:jobs.length,valuePence:sum(jobs)}))};
}
export type AnalyticsData=ReturnType<typeof adaptAnalytics>;

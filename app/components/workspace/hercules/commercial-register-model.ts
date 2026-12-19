import {classifyWorkspaceJobStage,type WorkspaceStageJob} from '../../../../lib/jobs/workspaceJobStage';
export type WonRecord=WorkspaceStageJob & {id:string;pickup_location?:string|null;pickup_postcode?:string|null;delivery_location?:string|null;delivery_postcode?:string|null;posterName?:string|null;posterMemberCode?:string|null};
export type WonFilter='all'|'awarded'|'allocated'|'in_progress'|'completed'|'exceptions';
export function uniqueRecords<T extends {id:string}>(rows:readonly T[]):T[]{return [...new Map(rows.map(row=>[row.id,row])).values()]}
export function matchesWon(row:WonRecord,filter:WonFilter,search:string){
 const status=classifyWorkspaceJobStage(row);
 return (filter==='all'||(filter==='exceptions'?['cancelled','expired','disputed','unknown'].includes(status):status===filter))&&(!search.trim()||[row.id,row.pickup_location,row.pickup_postcode,row.delivery_location,row.delivery_postcode,row.posterName,row.posterMemberCode].some(v=>String(v??'').toLowerCase().includes(search.trim().toLowerCase())));
}
export function wonMetrics(rows:readonly WonRecord[],complete:boolean){
 if(!complete)return null;
 const unique=uniqueRecords(rows);
 return {total:unique.length,awarded:unique.filter(r=>matchesWon(r,'awarded','')).length,allocated:unique.filter(r=>matchesWon(r,'allocated','')).length,live:unique.filter(r=>matchesWon(r,'in_progress','')).length,completed:unique.filter(r=>matchesWon(r,'completed','')).length};
}
export function customerQuoteMetrics<T extends {id:string;status:string;company_id?:string|null}>(rows:readonly T[],companyId:string|null,complete:boolean){
 if(!companyId||!complete)return null;
 const scoped=uniqueRecords(rows.filter(r=>r.company_id===companyId));
 const count=(...statuses:string[])=>scoped.filter(r=>statuses.includes(r.status)).length;
 return {draft:count('draft'),sent:count('sent'),accepted:count('accepted','converted'),declined:count('declined','withdrawn')};
}
export function receivedBidMetrics<T extends {id:string;bid_status:string;owner_company_id:string|null;job_id:string}>(rows:readonly T[],companyId:string|null,complete:boolean,pendingJobs:ReadonlySet<string>|null){
 if(!companyId||!complete)return null;
 const scoped=uniqueRecords(rows.filter(r=>r.owner_company_id===companyId));
 return {submitted:scoped.filter(r=>r.bid_status==='submitted').length,postings:new Set(scoped.map(r=>r.job_id)).size,pending:pendingJobs?new Set(scoped.filter(r=>pendingJobs.has(r.job_id)).map(r=>r.job_id)).size:null,accepted:scoped.filter(r=>r.bid_status==='accepted').length};
}

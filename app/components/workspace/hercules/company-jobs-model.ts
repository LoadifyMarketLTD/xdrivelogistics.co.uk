import type {JobRow} from '../../../../lib/jobs/jobOperationalContract';
import type {Agreement} from './company-metrics';
/** Only a single verified effective carrier agreement provides the net value. Never cargo value. */
export function jobNetValue(jobId:string,companyId:string|null,agreements:Agreement[]|null):number|null{
 if(!companyId||agreements===null)return null;
 const matches=agreements.filter(a=>a.job_id===jobId&&a.supplier_company_id===companyId&&a.agreement_status==='accepted');
 const a=matches[0];
 if(!a||a.currency!=='GBP'||typeof a.agreed_amount!=='number'||!Number.isFinite(a.agreed_amount)||a.agreed_amount<0||matches.some(b=>b.id!==a.id||b.currency!==a.currency||b.agreed_amount!==a.agreed_amount))return null;
 return a.agreed_amount;
}
export type JobSortKey='ref'|'customer'|'collection'|'value'|'status';
export type JobSort={key:JobSortKey;dir:'asc'|'desc'}|null;
export function sortCompanyJobs(rows:JobRow[],sort:JobSort,value:(job:JobRow)=>number|null):JobRow[]{
 if(!sort)return rows;
 const key=(job:JobRow)=>sort.key==='ref'?job.jobRef:sort.key==='customer'?job.client.name:sort.key==='collection'?(job.pickup.date?job.pickup.date+'T'+job.pickup.time:null):sort.key==='value'?value(job):job.status;
 return [...rows].sort((a,b)=>{const x=key(a),y=key(b);if(x===null)return y===null?0:1;if(y===null)return -1;return (x<y?-1:x>y?1:0)*(sort.dir==='asc'?1:-1)});
}

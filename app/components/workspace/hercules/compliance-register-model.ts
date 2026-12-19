export type CompanyComplianceRecord = {
 id:string; company_id:string; doc_type:string; file_path:string|null; status:string; expiry_date:string|null;
 review_notes:string|null; created_at:string; updated_at:string;
};
export type DocumentState = 'approved'|'expiring'|'expired'|'rejected'|'review'|'other';
export type DocumentFilter = 'all'|DocumentState|'needs_attention';
const DAY=86400000;
export function scopedDocuments(rows:CompanyComplianceRecord[],companyId:string|null){
 const unique=new Map<string,CompanyComplianceRecord>();
 if(companyId) for(const row of rows) if(row.company_id===companyId&&!unique.has(row.id))unique.set(row.id,row);
 return [...unique.values()];
}
export function daysToExpiry(value:string|null, now:Date){
 if(!value)return null;
 const expiry=Date.parse(value.slice(0,10)+'T00:00:00Z');
 const today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 return Number.isFinite(expiry)?Math.round((expiry-today)/DAY):null;
}
export function documentState(row:CompanyComplianceRecord,now:Date):DocumentState{
 const status=row.status.trim().toLowerCase(),days=daysToExpiry(row.expiry_date,now);
 if(status==='rejected')return 'rejected';
 if(status==='expired'||(days!==null&&days<0))return 'expired';
 if(['pending','under_review','in_review','submitted'].includes(status))return 'review';
 if(status==='approved')return days!==null&&days<=30?'expiring':'approved';
 return 'other';
}
export function documentMetrics(rows:CompanyComplianceRecord[],available:boolean,now:Date){
 if(!available)return {approval:null,expiring:null,attention:null,review:null};
 const states=rows.map(row=>documentState(row,now));
 // Recorded document status only, not a commercial eligibility assessment.
 return {approval:rows.length?Math.round(states.filter(s=>s==='approved'||s==='expiring').length*100/rows.length):null,
 expiring:states.filter(s=>s==='expiring').length,attention:states.filter(s=>s==='expired'||s==='rejected').length,
 review:states.filter(s=>s==='review').length};
}
export function filterDocuments(rows:CompanyComplianceRecord[],filter:DocumentFilter,search:string,now:Date){
 const q=search.trim().toLowerCase();
 return rows.filter(row=>{
 const state=documentState(row,now);
 return (filter==='all'||(filter==='needs_attention'?(state==='expired'||state==='rejected'):state===filter))
 && (!q||[row.doc_type.replace(/_/g,' '),row.status.replace(/_/g,' '),row.review_notes??''].some(v=>v.toLowerCase().includes(q)));
 }).sort((a,b)=>(daysToExpiry(a.expiry_date,now)??Number.MAX_SAFE_INTEGER)-(daysToExpiry(b.expiry_date,now)??Number.MAX_SAFE_INTEGER)||a.id.localeCompare(b.id));
}

'use client';

import React from 'react';
import Link from 'next/link';
import type { TableColumn } from '../../_components/SuperAdminLiveTablePage';
import { formatDateTime } from '../../_components/superAdminFormatters';
import { getAuthHeader } from '../../_lib/getAuthHeader';

export type NotificationSeverity = 'Critical' | 'Warning' | 'Info' | 'Success';
export type NotificationRow = { id:string; user_id:string|null; entity_id?:string; type:string; title:string|null; message:string; status:string; category?:string; severity?:NotificationSeverity; processed:boolean; created_at:string; last_error:string|null; attempt_count:number|null; next_attempt_at:string|null; view_href?:string|null };
export type RetryFeedback = { tone:'success'|'error'; message:string };

const X = { navy:'#0B2F6B', blue:'#1D57D8', orange:'#F5A300', white:'#FFFFFF', charcoal:'#1A1F2B', light:'#F4F6F8', border:'#E5E7EB', muted:'#4B5563', danger:'#C62828', success:'#1F7A3D' } as const;
export const notificationsTableProps = { icon:'notifications', title:'Notification Centre', sectionLabel:'Platform', description:'Operational notifications with category, severity, delivery state and governed recovery actions.', summaryField:'summary', noteField:'note', diagnosticField:'diagnosticNote', emptyMessage:'No notifications match the selected filters.' } as const;

export async function performNotificationRetry({notificationId,reason,getAuthHeaderImpl=getAuthHeader,fetchImpl=fetch,onSuccess}:{notificationId:string;reason:string;getAuthHeaderImpl?:typeof getAuthHeader;fetchImpl?:typeof fetch;onSuccess?:()=>void|Promise<void>}):Promise<RetryFeedback>{
 const trimmedReason=reason.trim(); if(trimmedReason.length<5)return{tone:'error',message:'Enter a retry reason of at least 5 characters.'};
 const auth=await getAuthHeaderImpl(); if(!auth)return{tone:'error',message:'Authentication session is unavailable.'}; let response:Response;
 try{response=await fetchImpl('/api/super-admin/platform',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify({section:'notifications',action:'retry',notificationId,reason:trimmedReason})});}catch{return{tone:'error',message:'Notification retry is currently unavailable.'};}
 const body=await response.json().catch(()=>null) as {error?:string}|null; if(!response.ok)return{tone:'error',message:body?.error??'Notification retry is currently unavailable.'}; await onSuccess?.(); return{tone:'success',message:'Retry queued and audit recorded.'};
}
const severityColor:Record<NotificationSeverity,string>={Critical:X.danger,Warning:X.navy,Info:X.blue,Success:X.success};
const fallbackSeverity=(row:NotificationRow):NotificationSeverity=>row.status==='failed'?'Critical':row.status==='pending'?'Warning':row.status==='sent'?'Success':'Info';
const actionStyle={minHeight:'44px',display:'grid',placeItems:'center',padding:'0 10px',borderRadius:'4px',fontSize: '14px',fontWeight:700,textDecoration:'none'} as const;

export function createNotificationColumns({pendingById,feedbackById,onRetry}:{pendingById:Record<string,boolean>;feedbackById:Record<string,RetryFeedback|undefined>;onRetry:(notificationId:string)=>void|Promise<void>}):TableColumn<NotificationRow>[] { return [
 {key:'notification',label:'Notification',render:(row)=><div style={{minWidth:'220px'}}><div style={{font:'var(--sa-type-table-value-emphasis)',fontWeight:row.processed?500:600,color:X.charcoal}}>{row.title??'(no title)'}</div><div style={{fontSize: '14px',color:X.muted,marginTop:'2px',lineHeight:1.4}}>{row.message}</div></div>},
 {key:'category',label:'Category',render:(row)=><span style={{fontSize: '14px',fontWeight:700,color:X.navy,background:'#F4F6F8',border:`1px solid ${X.border}`,borderRadius:'4px',padding:'3px 6px'}}>{row.category??'Platform'}</span>},
 {key:'severity',label:'Severity',render:(row)=>{const severity=row.severity??fallbackSeverity(row);const color=severityColor[severity];return <span style={{font:'var(--sa-type-status-badge)',color,border:`1px solid ${color}55`,borderRadius:'4px',padding:'3px 6px',background:severity==='Warning'?'#F59E0B':X.white}}>{severity}</span>;}},
 {key:'status',label:'Delivery',render:(row)=><span style={{fontSize: '14px',fontWeight:600,background:row.status==='pending'?'#F59E0B':'transparent',color:row.status==='failed'?X.danger:row.status==='pending'?X.navy:row.status==='sent'?X.success:X.muted}}>{row.status}</span>},
 {key:'failure_detail',label:'Failure detail',render:(row)=><div style={{fontSize: '14px',color:X.muted,maxWidth:'260px'}}>{row.last_error?<><div style={{color:X.danger,fontWeight:600}}>Delivery failed</div><div style={{marginTop:'2px'}}>Attempts: {row.attempt_count??'—'} {row.next_attempt_at?`· next ${formatDateTime(row.next_attempt_at)}`:''}</div></>:'—'}</div>},
 {key:'created_at',label:'Created',render:(row)=><span style={{fontSize: '14px',whiteSpace:'nowrap'}}>{formatDateTime(row.created_at)}</span>},
 {key:'actions',label:'Actions',render:(row)=>{const eligible=row.status==='failed'||row.status==='skipped';const pending=pendingById[row.id]===true;const feedback=feedbackById[row.id];return <div style={{display:'flex',gap:'6px',alignItems:'center',minWidth:'150px',flexWrap:'wrap'}}>{row.view_href&&<Link href={row.view_href} style={{...actionStyle,border:`1px solid ${X.blue}`,background:X.blue,color:X.white}}>View</Link>}<button type='button' disabled={!eligible||pending} onClick={()=>{void onRetry(row.id);}} style={{...actionStyle,border:`1px solid ${eligible&&!pending?X.blue:X.border}`,background:eligible&&!pending?X.white:X.light,color:eligible&&!pending?X.blue:'#4B5563',cursor:eligible&&!pending?'pointer':'not-allowed'}}>{pending?'Retrying…':'Retry'}</button>{feedback&&<div style={{fontSize: '14px',color:feedback.tone==='success'?X.success:X.danger}}>{feedback.message}</div>}</div>;}}
]; }
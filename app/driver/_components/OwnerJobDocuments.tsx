'use client';
import {useEffect,useState} from 'react';
import {readRouteAuthHeader} from '../../../lib/routeAuthCookie';
import {AlertBanner,EmptyState} from '../../components/workspace/WorkspaceUI';
import Panel from '../../components/workspace/hercules/original/components/panel';
import {Button} from '../../components/workspace/hercules/original/components/ui/button';
import {safeOwnerDocumentUrl} from './ownerDocumentPresentation';
type DocumentRecord={id:string;name:string;type:string;createdAt:string|null;url:string|null};
export default function OwnerJobDocuments({jobId}:{jobId:string}){
 const [records,setRecords]=useState<DocumentRecord[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');setRecords([]);
  void (async()=>{try{
   const auth=await readRouteAuthHeader();if(!auth)throw Error('Your session has expired. Sign in again.');
   const response=await fetch('/api/driver/jobs/'+encodeURIComponent(jobId)+'/documents',{headers:{Authorization:auth},cache:'no-store',signal:controller.signal});
   const payload=await response.json().catch(()=>null) as {documents?:DocumentRecord[];error?:string}|null;
   if(!response.ok||!Array.isArray(payload?.documents))throw Error(payload?.error||'Documents could not be verified.');
   if(!controller.signal.aborted)setRecords(payload.documents);
  }catch(cause){if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Documents could not be loaded.');}
  finally{if(!controller.signal.aborted)setLoading(false);}})();
  return ()=>controller.abort();
 },[jobId,revision]);
 return <Panel ariaLabel="Booking documents" bodyClassName="space-y-3 p-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><strong>{loading?'Checking document register':error?'Document register unavailable':records.length+' documents'}</strong><Button variant="secondary" disabled={loading} onClick={()=>setRevision(x=>x+1)}>Refresh document links</Button></div>
  {loading?<p role="status">Loading verified documents...</p>:error?<AlertBanner tone="warning">{error}</AlertBanner>:!records.length?<EmptyState compact title="No job documents attached"/>:
   <div className="grid gap-3">{records.map(doc=>{const url=safeOwnerDocumentUrl(doc.url);const date=doc.createdAt?new Date(doc.createdAt):null;return <article key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3"><div className="grid min-w-0 gap-1 break-words text-sm"><strong>{doc.name}</strong><small className="text-muted-foreground">{doc.type.replace(/_/g,' ')} · {date&&!Number.isNaN(date.getTime())?date.toLocaleString('en-GB'):'Date not recorded'}</small></div>{url?<a className="text-sm font-semibold text-primary underline-offset-4 hover:underline" href={url} target="_blank" rel="noopener noreferrer" aria-label={'Open '+doc.name}>Open document</a>:<span role="status">Secure file unavailable</span>}</article>})}</div>}
  <small className="text-muted-foreground">Only authorised, job-linked documents are opened. Refresh links if they expire.</small>
 </Panel>;
}

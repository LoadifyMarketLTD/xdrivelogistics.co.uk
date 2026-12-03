import {useEffect,useState} from 'react';
import {driverGet} from './liveApi';
type Row={id:string;name:string;type:string;createdAt?:string;url?:string};
function safeLink(value:unknown):string|undefined {
  if(typeof value!=='string')return;
  try {const url=new URL(value);if(url.origin==='https://jqxlauexhkonixtjvljw.supabase.co'&&!url.username&&!url.password&&url.pathname.startsWith('/storage/v1/object/sign/')&&Boolean(url.searchParams.get('token')?.trim()))return url.href;} catch {}
}
export default function BookingAttachmentRegister({jobId,token}:{jobId:string;token:string}){
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<{token:string;jobId:string;rows?:Row[];failed?:boolean}|null>(null);
  const current=state?.token===token&&state.jobId===jobId?state:null;
  useEffect(()=>{let active=true;driverGet('/jobs/'+encodeURIComponent(jobId)+'/documents',token).then(data=>{
    if(!Array.isArray(data.documents))throw new Error('Invalid documents response');
    const rows:Row[]=data.documents.filter((x):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)).filter(x=>typeof x.id==='string').map(x=>({id:String(x.id),name:typeof x.name==='string'?x.name:'Job document',type:typeof x.type==='string'?x.type:'Document',createdAt:typeof x.createdAt==='string'?x.createdAt:undefined,url:safeLink(x.url)}));
    if(active)setState({token,jobId,rows});
  }).catch(()=>{if(active)setState({token,jobId,failed:true})});return()=>{active=false}},[jobId,token,retry]);
  return <section className="rv-card" aria-label="Attachments"><h3>Attachments</h3>{!current?<p role="status">Loading authorized documents...</p>:current.failed?<><p role="status">Documents could not be verified.</p><button type="button" className="rv-outline" onClick={()=>{setState(null);setRetry(n=>n+1)}}>Retry documents</button></>:current.rows?.length?current.rows.map(row=><div className="rv-fact" key={row.id}><span>{row.type}</span>{row.url?<a href={row.url} target="_blank" rel="noopener noreferrer">{row.name}</a>:<strong>{row.name} (file unavailable)</strong>}</div>):<p>No visible attachments.</p>}</section>
}
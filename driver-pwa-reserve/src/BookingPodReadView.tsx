import {useEffect,useState} from 'react';
type Data=Record<string,unknown>;
const value=(x:unknown)=>x==null?'':String(x).trim();
function signed(x:unknown){try{const u=new URL(value(x));return u.origin==='https://jqxlauexhkonixtjvljw.supabase.co'&&!u.username&&!u.password&&u.pathname.startsWith('/storage/v1/object/sign/')&&Boolean(u.searchParams.get('token')?.trim())?u.href:undefined}catch{return undefined}}
const links=(x:unknown)=>Array.isArray(x)?x.map(signed).filter((u):u is string=>!!u):[];
function Field({label,data}:{label:string;data:unknown}){return value(data)?<div className="xd-pod-field"><strong>{label}:</strong><span>{value(data)}</span></div>:null}
export default function BookingPodReadView({jobId,token}:{jobId:string;token:string}){
 const [retry,setRetry]=useState(0);
 const [result,setResult]=useState<{key:string;pod?:Data|null;failed?:boolean}|null>(null);
 const [zoom,setZoom]=useState<string>();
 const key=jobId+'|'+token;
 const state=result?.key===key?result:null;
 useEffect(()=>{let active=true;const ctrl=new AbortController();setZoom(undefined);
 const base=import.meta.env.PROD?'/api/workspace/jobs/':'/xdrive-api/workspace/jobs/';
 fetch(base+encodeURIComponent(jobId)+'/pod',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:ctrl.signal}).then(async r=>{
 if(!r.ok)throw new Error('POD unavailable');const d=await r.json();
 if(d.jobId!==jobId||!('pod' in d)||(d.pod!==null&&(typeof d.pod!=='object'||Array.isArray(d.pod))))throw new Error('POD not verified');
 if(active)setResult({key,pod:d.pod});
 }).catch(()=>{if(active)setResult({key,failed:true})});return()=>{active=false;ctrl.abort()}},[jobId,token,retry,key]);
 if(!state)return <section className="rv-card" role="status">Loading authorised POD...</section>;
 if(state.failed)return <section className="rv-card"><p>POD could not be verified.</p><button className="rv-outline rv-wide" onClick={()=>{setResult(null);setRetry(x=>x+1)}}>Retry POD</button></section>;
 const p=state.pod;if(!p)return <section className="rv-card">No POD evidence available.</section>;
 const seen=new Set<string>();const notes=[['Delivery notes','deliveryNotes'],['Receiver notes','receiverNotes'],['Driver notes','driverNotes'],['Comments','comments']].filter(([,k])=>{const s=value(p[k]).replace(/\s+/g,' ');if(!s||seen.has(s))return false;seen.add(s);return true});
 const signature=signed(p.signatureData);
 const groups=[{title:'Recipient signature',urls:signature?[signature]:[]},{title:'Delivery photos',urls:links(p.deliveryPhotoUris)},{title:'Damage photos',urls:links(p.damagePhotoUris)}];
 const docs=links(p.documentUris);
 return <div className="xd-pod-read"><section className="rv-card"><h3>{value(p.canonicalStateLabel)||'POD evidence'}</h3>{[['Received by','receiverName'],['Company','receiverCompany'],['Date','date'],['Time','time']].map(([label,k])=><Field key={k} label={label} data={p[k]}/>)}</section>
 <section className="rv-card"><h3>Delivery details</h3>{!['quantityDelivered','noOfItems','deliveryStatus','itemsMissing','itemsDamaged','leftAt'].some(k=>value(p[k]))&&<p>Delivery details not supplied.</p>}<Field label="No. of items" data={p.quantityDelivered??p.noOfItems}/>{[['Delivery status','deliveryStatus'],['Missing','itemsMissing'],['Damaged','itemsDamaged'],['Left at','leftAt']].map(([label,k])=><Field key={k} label={label} data={p[k]}/>)}</section>
 {notes.length>0&&<section className="rv-card"><h3>Notes</h3>{notes.map(([label,k])=><Field key={k} label={label} data={p[k]}/>)}</section>}
 {groups.filter(g=>g.urls.length).map(g=><section className="rv-card" key={g.title}><h3>{g.title} ({g.urls.length})</h3>{g.urls.map((u,i)=><button type="button" key={i} className="xd-pod-photo" onClick={()=>setZoom(u)} aria-label={'View '+g.title+' '+(i+1)}><img src={u} alt={g.title+' '+(i+1)} loading="lazy"/></button>)}</section>)}
 {docs.length>0&&<section className="rv-card"><h3>POD documents</h3>{docs.map((u,i)=><a key={i} href={u} target="_blank" rel="noopener noreferrer">View document {i+1}</a>)}</section>}
 {zoom&&<div className="xd-pod-zoom" role="dialog" aria-modal="true" aria-label="Evidence preview"><button type="button" className="rv-outline" onClick={()=>setZoom(undefined)}>Close preview</button><img src={zoom} alt="Evidence preview"/></div>}</div>
}
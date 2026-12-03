import {useEffect,useState} from 'react';
import {driverGet,renewSession,platformJobReference,type LiveSession} from './liveApi';
import RouteMap from './RouteMap';
type PostedRow=Record<string,unknown>;
type Props={session:LiveSession;onSession:(s:LiveSession)=>void;selected:string|null;onSelect:(id:string|null)=>void;onMap:(id:string)=>void;map:boolean};
const str=(x:unknown)=>typeof x==='string'?x:'';
const label=(x:unknown)=>str(x).replaceAll('_',' ').replace(/\blwb\b/gi,'LWB').replace(/\bmwb\b/gi,'MWB').replace(/\bswb\b/gi,'SWB').replace(/\bvan\b/gi,'Van').replace(/\bluton\b/gi,'Luton');
const schedule=(x:unknown)=>{const v=str(x);return v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('en-GB',{timeZone:'Europe/London',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Not supplied'};
const state=(r:PostedRow)=>str(r.current_status||r.status).toLowerCase();
const active=(r:PostedRow)=>Boolean(str(r.id))&&Boolean(state(r))&&!['draft','cancelled','canceled','expired','deleted','delivered','pod_submitted','completed','invoiced','paid'].includes(state(r))&&!['draft','cancelled','canceled','expired','deleted'].includes(str(r.status).toLowerCase());
export default function ReservePostedBookings({session,onSession,selected,onSelect,onMap,map}:Props){
 const [rows,setRows]=useState<PostedRow[]|null>(null);
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{let current=true;setError('');setRows(null);
  void (async()=>{try{const next=await renewSession(session);const result=await driverGet('/posted-loads',next.token,20000);if(!Array.isArray(result.jobs))throw new Error('Posted booking records unavailable.');if(current){onSession(next);setRows(result.jobs.filter((r):r is PostedRow=>r!==null&&typeof r==='object'&&!Array.isArray(r)).filter(active));}}catch{if(current)setError('Posted bookings could not be loaded.');}})();
  return()=>{current=false};
 },[retry]);
 const record=rows?.find(r=>r.id===selected);
 const route=(r:PostedRow)=><div className="rv-route">{[['Collection',r.pickup_location,r.pickup_datetime],['Delivery',r.delivery_location,r.delivery_datetime]].map(([name,location,at])=><div className="rv-stop" key={str(name)}><i/><div><b>{str(location)||'Location not supplied'}</b><span>{str(name)}: {schedule(at)}</span></div></div>)}</div>;
 if(map&&record)return <RouteMap from={str(record.pickup_location)} to={str(record.delivery_location)} token={session.token} status="OPEN" onBack={()=>onSelect(str(record.id))}/>;
 return <>
  {selected&&<header className="xd-mobile-title xd-booking-reference"><button aria-label="Back" onClick={()=>onSelect(null)}>&#8592;</button><h1>Your Ref: {platformJobReference(selected)||'Not supplied'}</h1></header>}
  {error?<section className="rv-empty" role="status"><p>{error}</p><button className="rv-outline rv-wide" onClick={()=>setRetry(n=>n+1)}>Retry</button></section>:rows===null?<p className="rv-loading-inline" role="status">Loading posted bookings...</p>:selected?(record?<><section className="rv-card"><h3>Booking overview</h3><p>Transport status: {label(state(record))}</p><p>Posted: {schedule(record.created_at)}</p><p>Vehicle: {label(record.vehicle_type)||'Not supplied'}</p>{str(record.cargo_type)&&<p>Cargo: {label(record.cargo_type)}</p>}{str(record.customer_reference)&&<p>Customer reference: {str(record.customer_reference)}</p>}</section><section className="rv-card"><h3>Pickup Details</h3><p>{schedule(record.pickup_datetime)}</p><p>{str(record.pickup_location)||'Not supplied'}</p></section><section className="rv-card"><h3>Delivery Details</h3><p>{schedule(record.delivery_datetime)}</p><p>{str(record.delivery_location)||'Not supplied'}</p></section><button className="rv-primary rv-wide" onClick={()=>onMap(str(record.id))}>View on Map</button></>:<p role="status">This posted booking is no longer available in this register.</p>):rows.length?rows.map(r=><article key={str(r.id)} className="rv-card rv-job rv-commercial-list-card xd-booking-register-card"><div className="rv-jobhead"><div className="rv-job-identity"><strong>Your posted transport</strong><div className="rv-job-service"><b>{label(r.vehicle_type)||'Vehicle not supplied'}</b></div><small>Ref: {platformJobReference(str(r.id))}</small></div><div className="rv-card-head-actions"><span className="rv-chip">{label(state(r)).toUpperCase()}</span></div></div>{route(r)}<div className="rv-chips"><span>Posted: {schedule(r.created_at)}</span></div><div className="rv-actions"><button className="rv-outline rv-wide" onClick={()=>onSelect(str(r.id))}>View Booking Details</button></div></article>):<p className="rv-empty">No active posted bookings.</p>}
 </>;
}
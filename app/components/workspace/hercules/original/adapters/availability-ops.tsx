'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../../../../AuthContext';
import { useCompanyWorkspaceData } from '../../../useCompanyWorkspaceData';
import { fleetKnown } from '../../fleet-model';
import { dayKey } from '../../company-availability-model';
import { supabase } from '../../../../../../lib/supabaseClient';
import { hasWorkspaceCapability, resolveWorkspaceRole } from '../../../../../../lib/workspaceRole';
import type { DriverStatus } from '../lib/status';

const SLOTS = ['AM','PM','EVENING'] as const;
type Slot = {driver_id:string; day_of_week:number; slot:typeof SLOTS[number]; available:boolean};
type Driver = {id:string; name:string; company:string; homeBase:string; status:DriverStatus; weekAvailability:boolean[]};
type Ops = {data:{drivers:Driver[]}; anchor:number; actor:{driverId:null}; can:(permission:string)=>boolean; run:(command:{type:'toggleAvailability';driverId:string;day:number}, message?:string)=>void};
const Context=createContext<Ops|null>(null);
export function useOps(){const value=useContext(Context);if(!value)throw new Error('Missing XDrive availability adapter');return value;}
export function toHerculesStatus(value:string|null):DriverStatus {
  switch((value??'').trim().toLowerCase()) {
    case 'available':return 'available';case 'busy':case 'on_job':return 'on_job';
    case 'on_break':return 'on_break';case 'offline':case 'off_duty':return 'off_duty';default:return 'unknown';
  }
}
export function isFullDayAvailable(rows:Slot[],id:string,day:number){
  return SLOTS.every(slot=>rows.some(r=>r.driver_id===id&&r.day_of_week===day&&r.slot===slot&&r.available===true));
}
export function AvailabilityOpsProvider({children}:{children:ReactNode}){
  const {user,hasSupabaseSession}=useAuth();
  const workspace=useCompanyWorkspaceData(),companyId=workspace.companyId;
  const authorized=!!user&&hasSupabaseSession&&!!companyId&&user.companyId===companyId&&hasWorkspaceCapability(user.workspaceRole??resolveWorkspaceRole(user),'drivers.manage');
  const known=fleetKnown(workspace,'drivers');
  const scope=JSON.stringify([user?.id,companyId,authorized]);
  const [result,setResult]=useState<{scope:string;revision:number;rows:Slot[];error:string}|null>(null);
  const [revision,setRevision]=useState(0);
  const [message,setMessage]=useState<{scope:string;text:string;error:boolean}|null>(null);
  const [saving,setSaving]=useState(false);
  const lock=useRef(false);
  const current=authorized&&result?.scope===scope&&result.revision===revision?result:null;
  useEffect(()=>{
    if(!authorized||!known||!companyId)return;
    const abort=new AbortController();
    async function load(){
      try{
        const {data}=await supabase.auth.getSession();
        if(!data.session?.access_token)throw new Error('Session unavailable.');
        const response=await fetch('/api/admin/fleet/availability-slots?companyId='+encodeURIComponent(companyId!),{headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store',signal:abort.signal});
        const payload=await response.json();
        if(!response.ok||!Array.isArray(payload.slots))throw new Error(payload.error||'Schedule unavailable.');
        if(!abort.signal.aborted)setResult({scope,revision,rows:payload.slots,error:''});
      }catch(e){if(!abort.signal.aborted)setResult({scope,revision,rows:[],error:e instanceof Error?e.message:'Schedule unavailable.'});}
    }
    void load();return()=>abort.abort();
  },[authorized,known,companyId,scope,revision]);
  const drivers:Driver[]=known?workspace.drivers.map(d=>({id:d.id,name:d.display_name??d.email??'Driver',company:'Own company',homeBase:'Not recorded',status:toHerculesStatus(d.availability_status),weekAvailability:Array.from({length:7},(_,i)=>!!current&&!current.error&&isFullDayAvailable(current.rows,d.id,i))})):[];
  const run:Ops['run']=(command)=>{
    const driver=workspace.drivers.find(d=>d.id===command.driverId);
    if(!authorized||!companyId||!current||current.error||lock.current||!driver)return;
    if(driver.status!=='active'){setMessage({scope,text:'Only active drivers can be scheduled.',error:true});return;}
    const available=!isFullDayAvailable(current.rows,driver.id,command.day);
    // The original control toggles a whole day. Confirm replacement of any mixed or unrecorded periods.
    const dayRows=current.rows.filter(r=>r.driver_id===driver.id&&r.day_of_week===command.day);
    if(dayRows.length!==3||new Set(dayRows.map(r=>r.available)).size!==1){
      if(!window.confirm('Set all three periods (AM, PM, Evening) for this day to available? Existing partial declarations will be replaced.'))return;
    }
    lock.current=true;setSaving(true);setMessage(null);
    void (async()=>{
      try{
        const {data}=await supabase.auth.getSession();
        if(!data.session?.access_token)throw new Error('Session unavailable.');
        const response=await fetch('/api/admin/fleet/availability-slots',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({companyId,driverId:driver.id,day_of_week:command.day,slot:'DAY',available})});
        const payload=await response.json();
        if(!response.ok||!Array.isArray(payload.slots)||payload.slots.length!==3)throw new Error(payload.error||'Schedule could not be saved.');
        setResult(prev=>prev?.scope===scope&&prev.revision===revision?{...prev,rows:[...prev.rows.filter(r=>r.driver_id!==driver.id||r.day_of_week!==command.day),...payload.slots]}:prev);
        setMessage({scope,text:'Weekly availability saved.',error:false});
      }catch(e){setMessage({scope,text:e instanceof Error?e.message:'Schedule could not be saved.',error:true});setRevision(v=>v+1);}
      finally{lock.current=false;setSaving(false);}
    })();
  };
  if(!known||!current||current.error)return <div role={workspace.error||current?.error?'alert':'status'} className="p-4">{workspace.error||current?.error||(!authorized?'Schedule access unavailable.':'Loading verified weekly availability...')}<button type="button" onClick={()=>{setRevision(v=>v+1);void workspace.refresh();}} className="ml-2 underline">Retry</button></div>;
  return <Context.Provider value={{data:{drivers},anchor:Date.parse(dayKey(Date.now())+'T12:00:00Z'),actor:{driverId:null},can:p=>p==='availability.manage'&&authorized&&!saving,run}}>
    <div className="px-4 py-2 text-sm" role="status">A check means all three periods are available. A dash means full-day availability is not confirmed; review individual periods in <a className="underline" href="/admin/driver-availability">driver availability</a>. Changes apply to the recurring weekly schedule. <a className="underline" href="/admin/drivers">Manage drivers</a>. <button type="button" disabled={saving} className="underline" onClick={()=>{setRevision(v=>v+1);void workspace.refresh();}}>Refresh</button></div>
    {message?.scope===scope&&<p className="px-4 py-2" role={message.error?'alert':'status'}>{message.text}</p>}
    {children}
  </Context.Provider>;
}

'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, CheckCircle, Truck, CircleHelp } from 'lucide-react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import Panel from '../../components/workspace/hercules/original/components/panel';
import { fleetKnown } from '../../components/workspace/hercules/fleet-model';
import {Button} from '../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../components/workspace/hercules/original/components/ui/input';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { useAuth } from '../../components/AuthContext';
type Slot = { driver_id: string; day_of_week: number; slot: string; available: boolean };
type State = 'available' | 'busy' | 'offline' | 'unknown';
function availabilityState(value: string | null | undefined): State {
  const status = String(value ?? '').trim().toLowerCase();
  if (status === 'available') return 'available';
  if (['busy', 'on_job', 'on a job'].includes(status)) return 'busy';
  if (status === 'offline') return 'offline';
  return 'unknown';
}
const labels = { available: 'Available', busy: 'On job / Busy', offline: 'Offline', unknown: 'Unknown' };
const icons = { available: CheckCircle, busy: Truck, offline: Users, unknown: CircleHelp };
function DriverAvailabilityContent() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();
  const [tab, setTab] = useState<State | 'all'>('all');
  const [search, setSearch] = useState('');
  const known = fleetKnown(data, 'drivers');
  const { user, hasSupabaseSession } = useAuth();
  const scheduleAuthorized=!!user?.membershipRole && ['owner','admin','dispatcher'].includes(user.membershipRole) && user.companyId===data.companyId;
  const scheduleUnavailable=!isSupabaseConfigured||!hasSupabaseSession||!scheduleAuthorized||(!known&&!data.loading);
  const ids = data.drivers.map(d=>d.id).sort().join(',');
  const scope = JSON.stringify([user?.id, data.companyId, ids]);
  const [revision,setRevision] = useState(0);
  const [schedule,setSchedule] = useState<{scope:string; rows:Slot[]; error:boolean; revision:number}|null>(null);
  useEffect(()=>{
    let cancelled=false;
    if (!user?.id || !hasSupabaseSession || !scheduleAuthorized || !data.companyId || !known || !isSupabaseConfigured) return;
    const load=async()=>{
      try {
        const driverIds=ids.split(',').filter(Boolean);
        const rows:Slot[]=[];
        for(let i=0;i<driverIds.length;i+=30){
          const {data:slots,error}=await supabase.from('driver_availability_slots').select('driver_id,day_of_week,slot,available').in('driver_id',driverIds.slice(i,i+30)).limit(631);
          if(error || (slots?.length??0)>630) throw new Error('Schedule unavailable');
          rows.push(...(slots??[]));
        }
        if(!cancelled)setSchedule({scope,rows,error:false,revision});
      } catch { if(!cancelled)setSchedule({scope,rows:[],error:true,revision}); }
    };
    void load();
    return ()=>{cancelled=true;};
  },[scope,ids,user?.id,hasSupabaseSession,data.companyId,known,revision,scheduleAuthorized]);
  const currentSchedule=hasSupabaseSession&&scheduleAuthorized&&known&&schedule?.scope===scope&&schedule.revision===revision?schedule:null;
  const states = Object.keys(labels) as State[];
  const rows = data.drivers.filter(d => (tab === 'all' || availabilityState(d.availability_status) === tab) && [d.display_name,d.email,d.phone].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const today = new Date();
  const london = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(today);
  const datePart = (type: string) => london.find(p => p.type === type)?.value ?? '';
  const anchor = new Date(datePart('year')+'-'+datePart('month')+'-'+datePart('day')+'T12:00:00Z');
  anchor.setUTCDate(anchor.getUTCDate() - (anchor.getUTCDay()+6)%7);
  const days = Array.from({length:7},(_,i)=>new Date(anchor.getTime()+i*86400000));
  return (
    <div className="hercules-original-surface" data-hercules-driver-schedule><PageContainer>
      <PageHeader eyebrow="Resources" title="Driver Availability" description="Current recorded driver status and weekly planning. Recurring weekly schedule, separate from live status. Read-only company view." actions={<><Button variant="secondary" onClick={()=>router.push('/admin/live-availability')}>Live availability</Button><Button variant="secondary" disabled={data.loading} onClick={()=>{setRevision(v=>v+1);void data.refresh()}}>Refresh</Button></>}/>
      {data.error && <p role="alert" className="text-sm text-muted-foreground">{data.error}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{states.map(s=>{const Icon=icons[s];return <button type="button" key={s} aria-pressed={tab===s} className={"rounded-xl text-left "+(tab===s?"ring-2 ring-primary":"")} onClick={()=>setTab(tab===s?'all':s)}><KpiCard label={labels[s]} value={known?String(data.drivers.filter(d=>availabilityState(d.availability_status)===s).length):null} icon={Icon}/></button>;})}</div>
      <Panel><p className="px-4 py-2 text-sm" role="status">{scheduleUnavailable||currentSchedule?.error?"Weekly schedule unavailable.":!currentSchedule?"Weekly schedule not yet loaded.":"Saved slots only. Missing slots are not recorded."}</p>
        <div className="flex flex-wrap gap-2 border-b p-3"><Button variant="secondary" aria-pressed={tab==='all'} onClick={()=>setTab('all')}>All drivers {known?data.drivers.length:''}</Button><Input type="search" aria-label="Search drivers" placeholder="Name / email / phone" value={search} onChange={e=>setSearch(e.target.value)}/><Button variant="secondary" onClick={()=>{setSearch('');setTab('all')}}>Clear</Button></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-3 py-2 text-left" scope="col">Driver</th><th className="px-3 py-2 text-left" scope="col">Phone</th><th className="px-3 py-2 text-left" scope="col">Account</th><th className="px-3 py-2 text-left" scope="col">Now</th>{days.map(day=><th className="px-3 py-2 text-left" scope="col" key={day.toISOString()}>{day.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}</th>)}<th className="px-3 py-2 text-left" scope="col">Action</th></tr></thead><tbody className="divide-y">
        {data.loading?<tr><td colSpan={12} role="status">Loading drivers...</td></tr>:rows.length===0?<tr><td colSpan={12} role="status">{known?'No matching drivers':'Driver data unavailable'}</td></tr>:rows.map(d=><tr key={d.id} className="hover:bg-muted/30"><td className="px-3 py-2"><strong>{d.display_name||d.email||'Driver'}</strong>{d.future_position&&<small className="block text-xs text-muted-foreground">Future position: {d.future_position}</small>}</td><td className="px-3 py-2">{d.phone||'Not recorded'}</td><td className="px-3 py-2"><StatusBadge tone={d.status==='active'?'success':'neutral'}>{d.status||'unknown'}</StatusBadge></td><td className="px-3 py-2"><StatusBadge tone={availabilityState(d.availability_status)==='available'?'success':availabilityState(d.availability_status)==='busy'?'primary':'neutral'}>{labels[availabilityState(d.availability_status)]}</StatusBadge></td>{days.map((day,i)=><td key={day.toISOString()} className="px-3 py-2">{["AM","PM","EVENING"].map(slot=>{const saved=currentSchedule?.rows.find(r=>r.driver_id===d.id&&r.day_of_week===i&&r.slot===slot);return <small key={slot} className="block text-xs">{slot}: {saved?saved.available?"Available":"Unavailable":scheduleUnavailable||currentSchedule?.error?"Unavailable":!currentSchedule?"Loading":"Not recorded"}</small>})}</td>)}<td className="px-3 py-2"><Button variant="secondary" onClick={()=>router.push('/admin/drivers?manage=1&edit=' + encodeURIComponent(d.id))}>Manage</Button></td></tr>)}
        </tbody></table></div>
      </Panel>
    </PageContainer></div>
  );
}

export default function DriverAvailabilityPage() {
  return <ProtectedRoute allowedRoles={['owner','company_admin','company_staff']}><DriverAvailabilityContent /></ProtectedRoute>;
}

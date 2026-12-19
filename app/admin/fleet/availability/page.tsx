'use client';

// Replacement based on Hercules src/routes/_app/availability.tsx.
// The original status cards, search/filter toolbar and weekly calendar now own this route.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Minus, CircleHelp } from 'lucide-react';
import { supabase } from '../../../../lib/supabaseClient';
import { useAuth } from '../../../components/AuthContext';
import { hasWorkspaceCapability, resolveWorkspaceRole } from '../../../../lib/workspaceRole';
import { classifyWorkspaceJobStage, isCompanyExecutionJob } from '../../../../lib/jobs/workspaceJobStage';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import { useFleetAvailabilityPresence } from '../../../components/workspace/useFleetAvailabilityPresence';
import PageContainer from '../../../components/workspace/hercules/page-container';
import PageHeader from '../../../components/workspace/hercules/page-header';
import Panel from '../../../components/workspace/hercules/panel';
import StatusBadge, { type Tone } from '../../../components/workspace/hercules/status-badge';
import TableToolbar from '../../../components/workspace/hercules/table-toolbar';
import { cn } from '../../../components/workspace/hercules/class-names';
import { Button } from '../../../components/workspace/hercules/original-button';
import { dayKey, weekDays, currentAvailability, type State } from '../../../components/workspace/hercules/company-availability-model';
import { fleetKnown } from '../../../components/workspace/hercules/fleet-model';

const SLOTS = ['AM', 'PM', 'EVENING'] as const;
type SlotName = typeof SLOTS[number];
type Slot = { driver_id: string; day_of_week: number; slot: SlotName; available: boolean };
type Filter = 'all' | State;
const STATUS: Record<State, {label: string; tone: Tone}> = {
  available: {label: 'Available', tone: 'success'}, busy: {label: 'Busy', tone: 'primary'},
  offline: {label: 'Offline', tone: 'neutral'}, unknown: {label: 'Not recorded', tone: 'warning'},
};
const key = (id: string, day: number, slot: SlotName) => id + ':' + day + ':' + slot;
const norm = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();

export default function FleetAvailabilityPage() {
  const router = useRouter();
  const {user, hasSupabaseSession} = useAuth();
  const data = useCompanyWorkspaceData();
  const presence = useFleetAvailabilityPresence(data.companyId);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [schedule, setSchedule] = useState<{scope: string; revision: number; rows: Slot[]; error: string} | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const lock = useRef(false);
  const [message, setMessage] = useState<{scope: string; text: string; error: boolean} | null>(null);
  const known = fleetKnown(data, 'drivers');
  const authorized = !!user && hasSupabaseSession && !!data.companyId && user.companyId === data.companyId &&
    hasWorkspaceCapability(user.workspaceRole ?? resolveWorkspaceRole(user), 'drivers.manage');
  const scope = JSON.stringify([user?.id, data.companyId, authorized]);
  const companyId = data.companyId;
  const current = authorized && schedule?.scope === scope && schedule.revision === revision ? schedule : null;

  useEffect(() => {
    if (!authorized || !companyId || !known) return;
    const abort = new AbortController();
    async function load() {
      try {
        const {data: session} = await supabase.auth.getSession();
        if (!session.session?.access_token) throw new Error('Session unavailable.');
        const response = await fetch('/api/admin/fleet/availability-slots?companyId=' + encodeURIComponent(companyId!), {
          headers: {Authorization: 'Bearer ' + session.session.access_token}, cache: 'no-store', signal: abort.signal,
        });
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.slots)) throw new Error(result.error || 'Weekly schedule unavailable.');
        if (!abort.signal.aborted) setSchedule({scope, revision, rows: result.slots, error: ''});
      } catch (error) {
        if (!abort.signal.aborted) setSchedule({scope, revision, rows: [], error: error instanceof Error ? error.message : 'Schedule unavailable.'});
      }
    }
    void load();
    return () => abort.abort();
  }, [authorized, companyId, known, scope, revision]);

  const slotMap = useMemo(() => new Map((current?.rows ?? []).map(r => [key(r.driver_id, r.day_of_week, r.slot), r.available])), [current]);
  const activeRows = known ? data.drivers : [];
  const rows = activeRows.filter(d => (filter === 'all' || currentAvailability(d) === filter) &&
    [d.display_name, d.email, d.phone, d.future_position].some(v => norm(v).includes(norm(search))));
  const days = weekDays(), today = dayKey(Date.now());
  const perDay = days.map((_, i) => activeRows.filter(d => SLOTS.every(s => slotMap.get(key(d.id, i, s)) === true)).length);
  const dayLabel = (day: string) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', {weekday: 'long', timeZone: 'UTC'});

  async function toggle(driverId: string, day: number, slot: SlotName) {
    if (!authorized || !companyId || !current || current.error || lock.current) return;
    const value = !(slotMap.get(key(driverId, day, slot)) === true);
    lock.current = true;
    setSaving(key(driverId, day, slot));
    setMessage(null);
    try {
      const {data: session} = await supabase.auth.getSession();
      if (!session.session?.access_token) throw new Error('Session unavailable.');
      const response = await fetch('/api/admin/fleet/availability-slots', {
        method: 'PATCH', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + session.session.access_token},
        body: JSON.stringify({companyId, driverId, day_of_week: day, slot, available: value}),
      });
      const result = await response.json();
      if (!response.ok || !result.slot) throw new Error(result.error || 'Schedule could not be saved.');
      const saved: Slot = result.slot;
      setSchedule(previous => previous?.scope === scope && previous.revision === revision
        ? {...previous, rows: [...previous.rows.filter(r => key(r.driver_id,r.day_of_week,r.slot) !== key(driverId,day,slot)), saved]} : previous);
      setMessage({scope, text: 'Weekly availability saved.', error: false});
    } catch (error) {
      setMessage({scope, text: error instanceof Error ? error.message : 'Schedule could not be saved.', error: true});
    } finally { lock.current = false; setSaving(null); }
  }

  return (
    <PageContainer>
      <PageHeader eyebrow="Resources" title="Driver Availability"
        description="Current status and recurring weekly availability. Planning declarations do not replace allocation and eligibility checks."
        actions={<Button variant="secondary" disabled={data.loading || !!saving} onClick={() => {setRevision(r => r+1); void data.refresh();}}>Refresh</Button>}/>
      {data.error && <p role="alert">{data.error}</p>}
      {presence.error && <p role="alert">{presence.error}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(STATUS) as State[]).map(s => (
          <button key={s} type="button" aria-pressed={filter===s} onClick={() => setFilter(filter===s?'all':s)}
            className={cn("flex cursor-pointer items-center justify-between rounded-xl border bg-card p-4 text-left transition-shadow hover:shadow-sm",filter===s&&"ring-2 ring-primary")}>
            <div><p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">{STATUS[s].label}</p>
              <p className="pt-1 text-2xl font-semibold">{known ? activeRows.filter(d=>currentAvailability(d)===s).length : '—'}</p></div>
            <StatusBadge tone={STATUS[s].tone}>now</StatusBadge>
          </button>
        ))}
      </div>
      <Panel>
        <TableToolbar search={search} onSearch={setSearch} placeholder="Driver, email, phone, position..." value={filter} onChange={setFilter}
          filters={[{value:'all',label:'All drivers',count:known?activeRows.length:null}]}/>
        <p className="px-4 py-2 text-sm" role="status">{!authorized?'Schedule editing unavailable for this session.':current?.error||(!current?'Loading recurring weekly schedule…':'AM, PM and evening are saved separately; unrecorded is not unavailable.')}</p>
        {message?.scope===scope && <p className="px-4 py-2 text-sm" role={message.error?'alert':'status'}>{message.text}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-muted/60 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <tr><th className="px-4 py-2.5 text-left">Driver</th><th className="px-4 py-2.5 text-left">Now</th>
                {days.map((d,i)=><th key={d} className={cn("px-2 py-2.5 text-center",d===today&&"text-primary")}>{dayLabel(d)}
                  <span className="block text-xs font-normal normal-case">{current&&!current.error?perDay[i]+' free all day':'—'}</span></th>)}
                <th className="px-4 py-2.5 text-left">Fleet details</th><th className="px-4 py-2.5 text-left">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">{rows.map(d=>{
              const vehicles=data.vehicles.filter(v=>v.assigned_driver_id===d.id);
              const location=data.locations.filter(l=>l.driver_id===d.id).sort((a,b)=>(b.recorded_at??b.updated_at??'').localeCompare(a.recorded_at??a.updated_at??''))[0];
              const point=presence.points.filter(p=>p.driverId===d.id).sort((a,b)=>(b.recordedAt??'').localeCompare(a.recordedAt??''))[0];
              const newest=point&&(!location||(point.recordedAt??'')>(location.recorded_at??location.updated_at??''))?point:location;
              const job=data.jobs.filter(j=>j.assigned_driver_id===d.id&&isCompanyExecutionJob(j,data.companyId)&&['awarded','allocated','in_progress'].includes(classifyWorkspaceJobStage(j))).sort((a,b)=>Number(classifyWorkspaceJobStage(b)==='in_progress')-Number(classifyWorkspaceJobStage(a)==='in_progress'))[0];
              const docs=data.driverDocuments.filter(doc=>doc.driver_id===d.id);
              const name=d.display_name??d.email??'Driver';
              const status=currentAvailability(d);
              return <tr key={d.id} className="hover:bg-muted/30">
                <td className="px-4 py-2.5"><p className="font-medium">{name}</p><p className="text-sm text-muted-foreground">{d.future_position??'No published position'}</p></td>
                <td className="px-4 py-2.5"><StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge><p className="text-sm">{d.status??'Account status unknown'}</p></td>
                {days.map((day,i)=><td key={day} className="px-1.5 py-2"><div className="grid gap-1">{SLOTS.map(slot=>{
                  const k=key(d.id,i,slot), available=slotMap.get(k);
                  const label=available===undefined?'Not recorded':available?'Available':'Unavailable';
                  return <button key={slot} type="button" aria-label={name+' '+dayLabel(day)+' '+slot+': '+label+'; toggle availability'} aria-pressed={available===undefined?undefined:available}
                    disabled={!authorized||!current||!!current.error||!!saving||norm(d.status)!=='active'} onClick={()=>void toggle(d.id,i,slot)}
                    className={cn("flex h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-60",available===true?"bg-green-100 text-green-800":available===false?"bg-muted text-muted-foreground":"border border-dashed text-muted-foreground",day===today&&"ring-1 ring-primary/40")}>
                    {saving===k?'…':available===true?<Check className="size-4"/>:available===false?<Minus className="size-4"/>:<CircleHelp className="size-4"/>}<span className="text-xs">{slot==='EVENING'?'EVE':slot}</span>
                  </button>;
                })}</div></td>)}
                <td className="px-4 py-2.5 text-sm"><p>{vehicles.length===1?(vehicles[0].reg_plate??'No registration')+' / '+(vehicles[0].type??'Unknown type'):vehicles.length?vehicles.length+' assigned vehicles':'No assigned vehicle'}</p>
                  <p>{newest?newest.lat.toFixed(4)+', '+newest.lng.toFixed(4):'Location unavailable'}</p>
                  <p>{job?(job.pickup_postcode??job.pickup_location??'Collection')+' → '+(job.delivery_postcode??job.delivery_location??'Delivery')+' ('+classifyWorkspaceJobStage(job)+')':'No current or allocated job'}</p>
                  <p>{docs.length?docs.length+' document(s)':'No documents recorded'}</p></td>
                <td className="px-4 py-2.5"><Button variant="secondary" size="sm" onClick={()=>router.push('/admin/drivers?manage=1&edit='+encodeURIComponent(d.id))}>Manage</Button></td>
              </tr>;
            })}</tbody>
          </table>
          {!rows.length&&<p className="p-10 text-center text-sm text-muted-foreground">{data.loading?'Loading drivers…':known?'No drivers match.':'Driver records unavailable.'}</p>}
        </div>
      </Panel>
    </PageContainer>
  );
}

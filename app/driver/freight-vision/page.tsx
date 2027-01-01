'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { supabase } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { Clock, MapPin, Truck, AlertTriangle } from 'lucide-react';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import Panel from '../../components/workspace/hercules/original/components/panel';
import OpsMap from '../../components/workspace/hercules/original/components/map/ops-map';
import type { MapJob } from '../../components/workspace/hercules/original/components/map/ops-map-types';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { useVisibleRefresh } from '../../components/workspace/useVisibleRefresh';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import {verifiedLiveTracking} from '../_components/ownerTrackingEvidence';
import {driverMapJob} from '../_components/driverOriginalTrackingAdapter';

type JobRow = {
  id: string;
  pickup_location: string | null;
  pickup_postcode: string | null;
  delivery_location: string | null;
  delivery_postcode: string | null;
  delivery_datetime: string | null;
  current_status: string | null;
  status: string | null;
};

type TrackingSnapshot = {
  job_id: string;
  tracking_active?: boolean;
  fresh?: boolean;
  location?: {
    lat?: number | null;
    lng?: number | null;
    recorded_at?: string | null;
    speed_mph?: number | null;
  } | null;
  eta_risk?: {
    level?: 'on_time' | 'at_risk' | 'late';
    late_by_minutes?: number | null;
  } | null;
};

const route = (place: string | null, postcode: string | null) => {
  const address=(place??'').trim();
  const area=(postcode??'').trim();
  if (!address) return area || 'Not supplied';
  return area && !address.toUpperCase().includes(area.toUpperCase()) ? `${address} ${area}` : address;
};

const activeJob = (job: JobRow) => {
  const status = String(job.current_status ?? job.status ?? '').toLowerCase();
  return !['delivered', 'completed', 'cancelled', 'expired', 'paid', 'invoiced'].includes(status);
};

export default function DriverFreightVisionPage() {
  const router = useRouter();
  const { user } = useAuth();
  const ownerWeb=resolveWorkspaceRole(user)==='owner_driver';
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [trackingByJob, setTrackingByJob] = useState<Record<string, TrackingSnapshot>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<'split' | 'list' | 'map'>('split');
  const [scope, setScope] = useState<'all' | 'tracked'>('all');
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<'all' | 'on_time' | 'at_risk' | 'late' | 'untracked'>('all');
  const refreshInFlightRef = useRef(false);

  const load = useCallback(async ({ background = false }: { background?: boolean } = {}) => {
    if (refreshInFlightRef.current) return;
    if (!driverId) {
      setJobs([]);
      setTrackingByJob({});
      setLoading(false);
      return;
    }

    refreshInFlightRef.current = true;
    if (!background) setLoading(true);
    setError('');

    const { data, error: queryError } = await supabase
      .from('jobs')
      .select('id,pickup_location,pickup_postcode,delivery_location,delivery_postcode,delivery_datetime,current_status,status')
      .eq('assigned_driver_id', driverId)
      .order('pickup_datetime', { ascending: false })
      .limit(100);

    if (queryError) {
      if (!background) {
        setJobs([]);
        setTrackingByJob({});
      }
      setError('Freight Vision could not refresh the current Driver job register.');
      refreshInFlightRef.current = false;
      setLoading(false);
      return;
    }

    const nextJobs = (data ?? []) as JobRow[];
    setJobs(nextJobs);

    const live = nextJobs.filter(activeJob);
    const token = readRouteAuthAccessToken();
    if (!token || live.length === 0) {
      if (ownerWeb || !background || live.length === 0) setTrackingByJob({});
      if(ownerWeb && !token && live.length) setError('Live tracking session could not be verified.');
      refreshInFlightRef.current = false;
      setLoading(false);
      return;
    }

    const snapshots = await Promise.all(live.map(async (job) => {
      try {
        const response = await fetch(`/api/tracking/jobs/${job.id}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          ...(ownerWeb?{signal:AbortSignal.timeout(12000)}:{}),
        });
        if (!response.ok) return null;
        return await response.json() as TrackingSnapshot;
      } catch {
        return null;
      }
    }));

    setTrackingByJob((current) => {
      const next: Record<string, TrackingSnapshot> = {};
      live.forEach((job, index) => {
        const snapshot = snapshots[index];
        if (snapshot?.job_id===job.id) next[job.id] = snapshot;
        else if (background && current[job.id]) next[job.id] = {...current[job.id], fresh:false};
      });
      return next;
    });
    if(ownerWeb && snapshots.some((snapshot,index)=>snapshot?.job_id!==live[index].id))setError('Some tracking snapshots could not be verified. Unverified locations are not shown as live.');
    refreshInFlightRef.current = false;
    setLoading(false);
  }, [driverId,ownerWeb]);

  useEffect(() => { void load(); }, [load]);
  useVisibleRefresh(
    () => load({ background: true }),
    { enabled: Boolean(driverId), intervalMs: 30_000, minGapMs: 2_500 },
  );

  const liveJobs = useMemo(() => jobs.filter(activeJob), [jobs]);

  const baseVisible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return liveJobs.filter((job) => {
      const snapshot = trackingByJob[job.id];
      if (scope === 'tracked' && (ownerWeb?!verifiedLiveTracking(snapshot):!snapshot?.location)) return false;
      if (!needle) return true;
      return [job.id, job.pickup_location, job.pickup_postcode, job.delivery_location, job.delivery_postcode, job.current_status, job.status]
        .filter(Boolean).join(' ').toLowerCase().includes(needle);
    });
  }, [liveJobs, scope, search, trackingByJob,ownerWeb]);

  const visible = useMemo(() => baseVisible.filter((job) => {
    const snapshot = trackingByJob[job.id];
    if (riskFilter === 'all') return true;
    if (riskFilter === 'untracked') return ownerWeb?!verifiedLiveTracking(snapshot):!snapshot?.location;
    if(ownerWeb&&!verifiedLiveTracking(snapshot))return false;
    return snapshot?.eta_risk?.level === riskFilter;
  }), [baseVisible, riskFilter, trackingByJob,ownerWeb]);

  const mapPoints = useMemo<MapJob[]>(() => visible.flatMap(job => {
    const point=driverMapJob(job,trackingByJob[job.id],ownerWeb,route(job.pickup_location,job.pickup_postcode),route(job.delivery_location,job.delivery_postcode));
    return point?[point]:[];
  }),[trackingByJob,visible,ownerWeb]);

  const countRisk = (level: 'on_time' | 'at_risk' | 'late') =>
    baseVisible.filter((job) => (!ownerWeb||verifiedLiveTracking(trackingByJob[job.id]))&&trackingByJob[job.id]?.eta_risk?.level === level).length;
  const notTracked = baseVisible.filter((job) => ownerWeb?!verifiedLiveTracking(trackingByJob[job.id]):!trackingByJob[job.id]?.location).length;

  const openMap = () => {
    const first = mapPoints[0];
    const url = first
      ? `https://www.openstreetmap.org/?mlat=${first.lat}&mlon=${first.lng}#map=9/${first.lat}/${first.lng}`
      : 'https://www.openstreetmap.org/#map=6/54.5/-3.0';
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  // Original 4179 live-map composition, with existing authorized driver data.
  const available=!loading&&!error&&Boolean(driverId);
  const metric=(n:number)=>available?String(n):null;
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-live-map>
        <PageContainer className="max-w-none">
          <PageHeader eyebrow="Overview" title="Live Operations Map" description="Verified Driver jobs, GPS and ETA only when an approved tracking source is available."
            actions={<><Button variant="secondary" onClick={openMap}>Open Freight Vision in new window</Button><Button variant="secondary" onClick={()=>void load()} disabled={loading}>{loading?'Refreshing...':'Refresh'}</Button></>}
            toolbar={<>{user?.ownerDriverWorkspace===true&&<div className="flex flex-wrap gap-2" aria-label="My Fleet workspace">{[['/driver/fleet','Fleet Availability'],['/driver/vehicles','Vehicles'],['/driver/drivers-vehicles','Drivers & Vehicles'],['/driver/freight-vision','Tracking']].map(([href,label])=><Button key={href} variant={href==='/driver/freight-vision'?'default':'secondary'} size="sm" onClick={()=>router.push(href)}>{label}</Button>)}</div>}<div className="flex flex-wrap gap-2" role="group" aria-label="Freight Vision view">{(['split','list','map'] as const).map(value=><Button key={value} size="sm" variant={view===value?'default':'secondary'} aria-pressed={view===value} onClick={()=>setView(value)}>{value==='split'?'Split View':value==='list'?'List View':'Map View'}</Button>)}</div></>}
          />
          {error&&<Alert variant="destructive">{error}</Alert>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="On Time" value={metric(countRisk('on_time'))} icon={Clock} tone="success" />
            <KpiCard label="Behind ETA" value={metric(countRisk('at_risk'))} icon={Truck} tone="warning" />
            <KpiCard label="Late" value={metric(countRisk('late'))} icon={AlertTriangle} tone="danger" />
            <KpiCard label="Not Tracked / Not Started" value={metric(notTracked)} icon={MapPin} tone="neutral" />
          </div>
          <Panel>
            <TableToolbar<'all'|'tracked'> search={search} onSearch={setSearch} placeholder="Job or location" value={scope} onChange={value=>{setScope(value);setRiskFilter('all')}} filters={[{value:'all',label:'All In Progress'},{value:'tracked',label:'Live Tracked'}]}>
              <Button variant="secondary" size="sm" onClick={()=>{setScope('all');setSearch('');setRiskFilter('all')}}>My Driver Jobs</Button><Button variant="secondary" size="sm" onClick={()=>setSearch('')}>Clear</Button>
            </TableToolbar>
            <div className="flex flex-wrap items-center gap-2 border-b p-3" aria-label="ETA risk filter">
              <Button size="sm" variant={riskFilter==='all'?'default':'secondary'} onClick={()=>setRiskFilter('all')}>Total {baseVisible.length}</Button>
              <Button size="sm" variant={riskFilter==='on_time'?'default':'secondary'} onClick={()=>setRiskFilter('on_time')}>On Time</Button>
              <Button size="sm" variant={riskFilter==='at_risk'?'default':'secondary'} onClick={()=>setRiskFilter('at_risk')}>Behind ETA</Button>
              <Button size="sm" variant={riskFilter==='late'?'default':'secondary'} onClick={()=>setRiskFilter('late')}>Late</Button>
              <Button size="sm" variant={riskFilter==='untracked'?'default':'secondary'} onClick={()=>setRiskFilter('untracked')}>Not Tracked</Button><span className="text-xs text-muted-foreground">Auto refresh 30s</span>
            </div>
            <div className={view==='split'?'grid min-h-[640px] overflow-hidden rounded-xl border bg-card lg:grid-cols-[380px_1fr]':'grid overflow-hidden rounded-xl border bg-card'}>
              {view!=='map'&&<div className="flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
                <div className="flex flex-wrap gap-x-3 gap-y-1 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground"><span>{visible.length} loads</span><StatusBadge tone="success">Live GPS</StatusBadge><StatusBadge tone="warning">Stale position</StatusBadge><StatusBadge tone="neutral">No GPS</StatusBadge></div>
                <div className={view==='split'?'max-h-[260px] flex-1 divide-y overflow-y-auto lg:max-h-[580px]':'divide-y'}>
                  {visible.length===0?<p className="p-6 text-center text-sm text-muted-foreground">{loading?'Loading live jobs...':scope==='tracked'?'No approved live tracking positions are available.':'No visible Driver jobs'}</p>:visible.map(job=>{
                    const point=mapPoints.find(point=>point.id===job.id);
                    return <button key={job.id} type="button" onClick={()=>router.push('/driver/jobs/'+job.id)} className="w-full cursor-pointer space-y-2 px-4 py-3 text-left transition-colors hover:bg-muted/50">
                      <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold">{job.id.slice(0,8).toUpperCase()}</span><StatusBadge tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge></div>
                      <p className="truncate text-sm font-medium">{route(job.pickup_location,job.pickup_postcode)} to {route(job.delivery_location,job.delivery_postcode)}</p>
                      <p className="text-xs text-muted-foreground">Scheduled delivery: {job.delivery_datetime?new Date(job.delivery_datetime).toLocaleString('en-GB'):'Not supplied'}</p>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><StatusBadge tone={point?.tone??'neutral'}>{point?.label??'No GPS'}</StatusBadge><span>{point?.recordedAt?new Date(point.recordedAt).toLocaleString('en-GB'):'Verified live position not available'}</span></div>
                    </button>;
                  })}
                </div>
              </div>}
              {view!=='list'&&<OpsMap jobs={mapPoints} drivers={[]} onSelectJob={id=>router.push('/driver/jobs/'+id)} className="h-[520px] w-full lg:h-full" />}
            </div>
          </Panel>
          <p className="text-xs text-muted-foreground">XDrive Freight Vision uses authoritative Driver job status. Live GPS and traffic-aware ETA remain unavailable without an approved source. No position is fabricated.</p>
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

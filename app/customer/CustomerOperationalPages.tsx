'use client';
import HerculesTracking from '../components/workspace/hercules/tracking';
import OriginalLiveMap, { type LiveMapJob } from '../components/workspace/hercules/original/routes/_app/live-map';
import type { MapJob } from '../components/workspace/hercules/original/components/map/ops-map-types';
import OriginalStatusBadge from '../components/workspace/hercules/original/components/status-badge';
import { Button } from '../components/workspace/hercules/original/components/ui/button';
import { NativeSelect, NativeSelectOption } from '../components/workspace/hercules/original/components/ui/native-select';
import { useRouter, useSearchParams } from 'next/navigation';
import ShipperBookingRegister from '../broker/ShipperBookingRegister';


import HerculesMyLoads from '../components/workspace/hercules/original/routes/_app/loads';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { supabase } from '../../lib/supabaseClient';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../lib/jobs/workspaceJobStage';
import { CompanyJobSheetPanel } from '../components/workspace/CompanyJobSheetPanel';
import { useCompanyWorkspaceData, type WorkspaceJob } from '../components/workspace/useCompanyWorkspaceData';
import { useVisibleRefresh } from '../components/workspace/useVisibleRefresh';



type CustomerTrackingSnapshot = {
  tracking_active?: boolean;
  job_id?: string;
  driver?: {id?:string;display_name?:string}|null;
  location?: {lat:number;lng:number;recorded_at:string|null}|null;
  fresh?: boolean;
  eta?: { eta_at?: string | null; remaining_minutes?: number | null; remaining_miles?: number | null; late_by_minutes?: number | null } | null;
  eta_risk?: { level?: string; late_by_minutes?: number | null } | null;
  reason?: string | null;
};

export function CustomerLoadsOperationalPage() { return <HerculesMyLoads role="customer" />; }

export function CustomerAwardsOperationalPage() { return <ShipperBookingRegister role="customer" />; }

export function CustomerDeliveriesOperationalPage({role = "customer", forceView}: {role?:"broker"|"customer"; forceView?:"map"|"tracking"} = {}) {
  const router=useRouter();
  const params=useSearchParams();
  const view=forceView??(params.get("view")==="map"?"map":"tracking");
  const data = useCompanyWorkspaceData();
  const [tab, setTab] = useState<'all' | 'upcoming' | 'live' | 'delayed' | 'delivered' | 'photo_evidence'>('all');
  const [reference, setReference] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [trackingSnapshots, setTrackingSnapshots] = useState<Record<string, CustomerTrackingSnapshot>>({});
  const trackingRefreshInFlightRef = useRef(false);

  const trackingJobs = useMemo(() => data.companyId ? data.jobs.filter((job) => (role==='customer'||job.company_id===data.companyId) && ['awarded', 'allocated', 'in_progress', 'completed'].includes(classifyWorkspaceJobStage(job))) : [], [data.companyId,data.jobs,role]);
  const isDelayed = (job: WorkspaceJob) => classifyWorkspaceJobStage(job) === 'in_progress' && Boolean(job.delivery_datetime) && new Date(job.delivery_datetime as string).getTime() < Date.now();
  const rows = useMemo(() => {
    return trackingJobs.filter((job) => {
      const stage = classifyWorkspaceJobStage(job);
      if (tab === 'upcoming' && !['awarded', 'allocated'].includes(stage)) return false;
      if (tab === 'live' && stage !== 'in_progress') return false;
      if (tab === 'delayed' && !isDelayed(job)) return false;
      if (tab === 'delivered' && stage !== 'completed') return false;
      if (tab === 'photo_evidence' && (job.delivery_photos?.length ?? 0) === 0) return false;
      return true;
    });
  }, [reference, tab, trackingJobs]);
  const count = (target: typeof tab) => trackingJobs.filter((job) => target === 'all' || target === 'upcoming' ? (target === 'all' || ['awarded', 'allocated'].includes(classifyWorkspaceJobStage(job))) : target === 'live' ? classifyWorkspaceJobStage(job) === 'in_progress' : target === 'delayed' ? isDelayed(job) : target === 'delivered' ? classifyWorkspaceJobStage(job) === 'completed' : (job.delivery_photos?.length ?? 0) > 0).length;

  const loadTracking = useCallback(async ({ background = false }: { background?: boolean } = {}) => {
    if (trackingRefreshInFlightRef.current) return;
    trackingRefreshInFlightRef.current = true;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        if (!background) setTrackingSnapshots({});
        return;
      }
      const entries = await Promise.all(trackingJobs.map(async (job) => {
        try {
          const response = await fetch(`/api/tracking/jobs/${encodeURIComponent(job.id)}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (!response.ok) return [job.id, null] as const;
          const payload = await response.json().catch(() => ({})) as CustomerTrackingSnapshot;
          return [job.id, payload.job_id === job.id ? payload : null] as const;
        } catch {
          return [job.id, null] as const;
        }
      }));
      setTrackingSnapshots((current) => {
        const next: Record<string, CustomerTrackingSnapshot> = {};
        for (const [jobId, snapshot] of entries) {
          if (snapshot) next[jobId] = snapshot;
          else if (background && current[jobId]) next[jobId] = current[jobId];
          else next[jobId] = {};
        }
        return next;
      });
    } finally {
      trackingRefreshInFlightRef.current = false;
    }
  }, [trackingJobs]);

  useEffect(() => { void loadTracking(); }, [loadTracking]);
  useVisibleRefresh(
    () => loadTracking({ background: true }),
    { intervalMs: 30_000, minGapMs: 2_500 },
  );

  useEffect(() => { setExpanded(null); }, [tab, reference]);

  const toTrackingRow = (job: WorkspaceJob) => {
    const snapshot=trackingSnapshots[job.id];
    const eta=snapshot?.eta;
    const recordedAt=Date.parse(snapshot?.location?.recorded_at??'');
    const etaFresh=snapshot?.fresh===true&&Number.isFinite(recordedAt)&&Date.now()>=recordedAt&&Date.now()-recordedAt<=180000;
    const detail=[eta?.remaining_minutes!=null?Math.round(eta.remaining_minutes)+' min remaining':null,eta?.remaining_miles!=null?Number(eta.remaining_miles).toFixed(1)+' mi remaining':null,snapshot?.location&&!etaFresh?'Last position stale':null,(job.delivery_photos?.length??0)>0?'Delivery photo available':'Full POD state in booking'].filter(Boolean).join(' · ');
    const delayed=isDelayed(job);
    const trackingState = delayed ? <OriginalStatusBadge tone="danger">Delayed</OriginalStatusBadge> : eta?.eta_at&&etaFresh ? <OriginalStatusBadge tone="success">Live ETA</OriginalStatusBadge> : snapshot?.tracking_active ? <OriginalStatusBadge tone="info">Tracking active</OriginalStatusBadge> : <OriginalStatusBadge tone="warning">Awaiting live position</OriginalStatusBadge>;
    return {job,delayed,etaAt:eta?.eta_at??null,etaFresh,detail,trackingState};
  };
  const link=(id:string)=>role==='broker'?'/broker/jobs?job='+encodeURIComponent(id):'/customer/jobs/'+encodeURIComponent(id);
  const mapAvailable=!data.loading&&!!data.companyId&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData;
  if(view==='map'){
    const active=mapAvailable?trackingJobs.filter(job=>classifyWorkspaceJobStage(job)!=='completed'):[];
    const validPosition=(job:WorkspaceJob)=>{
      const snapshot=trackingSnapshots[job.id];
      const location=snapshot?.location;
      if(snapshot?.job_id!==job.id||!snapshot.tracking_active||!location||!Number.isFinite(location.lat)||!Number.isFinite(location.lng)||Math.abs(location.lat)>90||Math.abs(location.lng)>180) return null;
      return location;
    };
    const live:LiveMapJob[]=active.map(job=>{
      const snapshot=trackingSnapshots[job.id];
      const status=normalizedJobStatus(job), delayed=isDelayed(job);
      const hasPosition=validPosition(job)!==null;
      return {id:job.id,reference:job.booking_reference||job.customer_reference||'XDL-'+job.id.slice(0,8).toUpperCase(),registration:null,origin:job.pickup_location||job.pickup_postcode||'Collection not supplied',destination:job.delivery_location||job.delivery_postcode||'Delivery not supplied',driverName:snapshot?.driver?.display_name??null,vehicleType:job.vehicle_type??null,statusLabel:workspaceJobOperationalLabel(job),tone:delayed?'danger':'primary',gps:!hasPosition?'unavailable':snapshot?.fresh===true&&Number.isFinite(Date.parse(snapshot.location?.recorded_at??''))&&Date.now()-Date.parse(snapshot.location?.recorded_at??'')<=180000&&Date.now()>=Date.parse(snapshot.location?.recorded_at??'')?'live':'stale',deliveryAt:job.delivery_datetime,moving:['loaded','collected','in_transit','on_my_way_to_delivery','on_site_delivery'].includes(status),collecting:['on_my_way','on_my_way_to_pickup','on_site_pickup'].includes(status),delayed};
    });
    const mapJobs:MapJob[]=live.flatMap(record=>{
      const job=active.find(j=>j.id===record.id)!;
      const position=validPosition(job);
      return position?[{id:job.id,reference:record.reference,origin:record.origin,destination:record.destination,lat:position.lat,lng:position.lng,tone:record.gps==='stale'?'warning' as const:record.tone,label:record.statusLabel,recordedAt:position.recorded_at}]:[];
    });
    return <div className="hercules-original-surface" data-hercules-shipper-map={role}>
      {data.error&&<p role="alert">{data.error}</p>}
      <OriginalLiveMap live={live} mapJobs={mapJobs} mapDrivers={[]} ready={mapAvailable} loading={data.loading} renderJobSheet={(id,close)=>id&&active.some(job=>job.id===id)?<div className="space-y-3 p-3"><Button variant="secondary" onClick={close}>Close booking</Button><Button onClick={()=>router.push(link(id))}>Open full booking</Button><CompanyJobSheetPanel jobId={id} mode={role}/></div>:null}/>
    </div>;
  }
  return <HerculesTracking description="Track awarded transport from collection through live movement and delivery." actionLabel="Open full booking" actionHref={link} rows={rows.map(toTrackingRow)} allRows={trackingJobs.map(toTrackingRow)} available={mapAvailable} loading={data.loading} error={data.error} search={reference} onSearch={setReference} onRefresh={()=>{void data.refresh();void loadTracking();}} selected={expanded} onOpen={id=>setExpanded(expanded===id?null:id)} controls={<NativeSelect aria-label="Tracking states" value={tab} onChange={e=>setTab(e.target.value as typeof tab)}>{(['all','upcoming','live','delayed','delivered','photo_evidence'] as const).map(item=><NativeSelectOption key={item} value={item}>{item==='all'?'All':item==='photo_evidence'?'Photo Evidence':item[0].toUpperCase()+item.slice(1)} {mapAvailable?count(item):'Unavailable'}</NativeSelectOption>)}</NativeSelect>} renderDetails={id=><div className="space-y-3"><div className="flex justify-end"><Button variant="secondary" onClick={()=>setExpanded(null)}>Close booking</Button></div><CompanyJobSheetPanel jobId={id} mode={role}/></div>}/>;
}
'use client';
import HerculesTracking from '../components/workspace/hercules/tracking';
import HerculesBookingRegister from '../components/workspace/hercules/booking-register';


import HerculesMyLoads from '../components/workspace/hercules/original/routes/_app/loads';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { supabase } from '../../lib/supabaseClient';
import { classifyWorkspaceJobStage } from '../../lib/jobs/workspaceJobStage';
import { CompanyJobSheetPanel } from '../components/workspace/CompanyJobSheetPanel';
import { useCompanyWorkspaceData, type WorkspaceJob } from '../components/workspace/useCompanyWorkspaceData';
import { useVisibleRefresh } from '../components/workspace/useVisibleRefresh';

import {
  ActionButton,


  StatusBadge,
} from '../components/workspace/WorkspaceUI';

type CustomerTrackingSnapshot = {
  tracking_active?: boolean;
  fresh?: boolean;
  eta?: { eta_at?: string | null; remaining_minutes?: number | null; remaining_miles?: number | null; late_by_minutes?: number | null } | null;
  eta_risk?: { level?: string; late_by_minutes?: number | null } | null;
  reason?: string | null;
};

export function CustomerLoadsOperationalPage() { return <HerculesMyLoads role="customer" />; }

export function CustomerAwardsOperationalPage() { return <HerculesBookingRegister role="customer" />; }

export function CustomerDeliveriesOperationalPage() {
  const data = useCompanyWorkspaceData();
  const [tab, setTab] = useState<'all' | 'upcoming' | 'live' | 'delayed' | 'delivered' | 'photo_evidence'>('all');
  const [reference, setReference] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [trackingSnapshots, setTrackingSnapshots] = useState<Record<string, CustomerTrackingSnapshot>>({});
  const trackingRefreshInFlightRef = useRef(false);

  const trackingJobs = useMemo(() => data.jobs.filter((job) => ['awarded', 'allocated', 'in_progress', 'completed'].includes(classifyWorkspaceJobStage(job))), [data.jobs]);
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
          return [job.id, payload] as const;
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
    const detail=[eta?.remaining_minutes!=null?Math.round(eta.remaining_minutes)+' min remaining':null,eta?.remaining_miles!=null?Number(eta.remaining_miles).toFixed(1)+' mi remaining':null,snapshot?.fresh===false?'Last position stale':null,(job.delivery_photos?.length??0)>0?'Delivery photo available':'Full POD state in booking'].filter(Boolean).join(' · ');
    const delayed=isDelayed(job);
    const trackingState = delayed ? <StatusBadge value="Delayed" tone="red" /> : eta?.eta_at&&snapshot?.fresh===true ? <StatusBadge value="Live ETA" tone="green" /> : snapshot?.tracking_active ? <StatusBadge value="Tracking active" tone="blue" /> : <StatusBadge value="Awaiting live position" tone="orange" />;
    return {job,delayed,etaAt:eta?.eta_at??null,etaFresh:snapshot?.fresh===true,detail,trackingState};
  };
  return <HerculesTracking description="Track awarded transport from collection through live movement and delivery." actionLabel="Open full booking" actionHref={id=>'/customer/jobs/'+encodeURIComponent(id)} rows={rows.map(toTrackingRow)} allRows={trackingJobs.map(toTrackingRow)} available={!data.loading&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData} loading={data.loading} error={data.error} search={reference} onSearch={setReference} onRefresh={()=>{void data.refresh();void loadTracking();}} selected={expanded} onOpen={id=>setExpanded(expanded===id?null:id)} controls={<div className="workspace-tab-strip" role="tablist" aria-label="Tracking states">{(['all','upcoming','live','delayed','delivered','photo_evidence'] as const).map(item=><button type="button" role="tab" key={item} aria-selected={tab===item} data-active={tab===item?'true':'false'} onClick={()=>setTab(item)}>{item==='all'?'All':item==='photo_evidence'?'Photo Evidence':item[0].toUpperCase()+item.slice(1)} {!data.loading&&data.datasets.jobs.availability==='available'&&!data.datasets.jobs.partialData&&!data.datasets.jobs.limitedData?count(item):'—'}</button>)}</div>} renderDetails={id=><><div style={{display:'flex',justifyContent:'flex-end',marginBottom:8}}><ActionButton tone="secondary" onClick={()=>setExpanded(null)}>Close booking</ActionButton></div><CompanyJobSheetPanel jobId={id} mode="customer"/></>}/>;
}

'use client';
import HerculesPageHeader from '../components/workspace/hercules/page-header';
import HerculesDriverDashboard from '../components/workspace/hercules/driver';
import HerculesOwnerDriverDashboard from '../components/workspace/hercules/owner-driver';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../components/AuthContext';
import { useCompanyWorkspaceData } from '../components/workspace/useCompanyWorkspaceData';
import {
  ActionButton,
  AlertBanner,
} from '../components/workspace/WorkspaceUI';
import { canonicalJobStatus, filterJobsForDriver } from '../../lib/driverDashboard';
import {
  jobLifecyclePresentationGroup,
  nextDriverExecutionStatus,
} from '../../lib/jobs/jobLifecyclePresentation';
import { workspaceJobPresentationStatus } from '../../lib/jobs/workspaceJobStage';
import { resolveWorkspaceRole } from '../../lib/workspaceRole';
import { isSupabaseConfigured, supabase } from '../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../lib/routeAuthCookie';
import { VEHICLE_TYPE_LABELS } from '../../lib/vehicleTypes';
import DriverWorkspaceShell from './_components/DriverWorkspaceShell';
import MasterWorkspace from '../try-xdrive-demo/components/MasterWorkspace';

type DriverProfile = {
  availability_status: string | null;
  status: string | null;
  future_position: string | null;
  future_position_date: string | null;
};

type DriverVehicle = {
  id: string;
  type: string | null;
  reg_plate: string | null;
  make: string | null;
  model: string | null;
};

type DriverCommercialSummary = {
  period: string;
  revenueGross: number;
  subcontractSpend: number;
  recordedGrossMargin: number;
  accountsPayable: {
    received: number;
    dueForPayment: number;
    awaitingPayment: number;
    totalGross: number;
  };
  bookingsSubcontracted: number;
  feedback90Days: {
    received: number;
    given: number;
    receivedRatingAverage: number | null;
  };
};

type DriverAction = {
  label: string;
  description: string;
  mode: 'transition' | 'open';
};

const ACTIONS: Readonly<Record<string, DriverAction>> = {
  allocated: {
    label: 'Accept job',
    description: 'Accept this booking before starting the collection journey.',
    mode: 'transition',
  },
  accepted: {
    label: 'On my way to pickup',
    description: 'Confirm departure for the collection point.',
    mode: 'transition',
  },
  on_my_way: {
    label: 'On site at pickup',
    description: 'Confirm arrival at the collection point.',
    mode: 'transition',
  },
  on_site_pickup: {
    label: 'Add collection evidence',
    description: 'Open the job to add collection evidence before loading.',
    mode: 'open',
  },
  loaded: {
    label: 'On my way to delivery',
    description: 'Confirm departure from collection with the goods on board.',
    mode: 'transition',
  },
  in_transit: {
    label: 'On site at delivery',
    description: 'Confirm arrival at the delivery point.',
    mode: 'transition',
  },
  on_site_delivery: {
    label: 'Capture POD',
    description: 'Open the job to capture delivery evidence and signature.',
    mode: 'open',
  },
  delivered: {
    label: 'Complete job',
    description: 'Close the delivered job after POD has been captured.',
    mode: 'transition',
  },
};

const humanize = (value: string | null | undefined) =>
  value ? value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase()) : 'Unavailable';

const vehicleLabel = (value: string | null | undefined) =>
  value ? (VEHICLE_TYPE_LABELS[value] ?? humanize(value)) : 'Not assigned';

function DriverDashboardContent() {
  const router = useRouter();
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();

  const workspaceRole = resolveWorkspaceRole(user);
  const ownerDriver = workspaceRole === 'owner_driver';
  const commercialAccess = ownerDriver || user?.canCommercialBid === true;

  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [vehicle, setVehicle] = useState<DriverVehicle | null>(null);
  const [contextError, setContextError] = useState('');
  const [contextLoading, setContextLoading] = useState(true);
  const [transitioningJobId, setTransitioningJobId] = useState<string | null>(null);
  const [decliningJobId, setDecliningJobId] = useState<string | null>(null);
  const [transitionError, setTransitionError] = useState('');
  const [transitionMessage, setTransitionMessage] = useState('');
  const commercialRequestSequence=useRef(0);
  const [commercialSummary, setCommercialSummary] = useState<DriverCommercialSummary | null>(null);
  const [commercialSummaryLoading, setCommercialSummaryLoading] = useState(false);
  const [commercialSummaryError, setCommercialSummaryError] = useState('');
  const [commercialPeriod, setCommercialPeriod] = useState<'today' | '7d' | '30d' | 'all' | 'custom'>('today');
  const [commercialFrom, setCommercialFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [commercialTo, setCommercialTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [memberNameByJob, setMemberNameByJob] = useState<Record<string, string>>({});

  const myJobs = useMemo(
    () => filterJobsForDriver(data.jobs, { driverId: user?.driverId, ownerDriver }),
    [data.jobs, ownerDriver, user?.driverId],
  );

  const activeJobs = useMemo(
    () => myJobs
      .filter((job) => jobLifecyclePresentationGroup(workspaceJobPresentationStatus(job)) === 'active')
      .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''))),
    [myJobs],
  );

  const upcomingJobs = useMemo(
    () => myJobs
      .filter((job) => jobLifecyclePresentationGroup(workspaceJobPresentationStatus(job)) === 'upcoming')
      .sort((a, b) => String(a.pickup_datetime ?? '').localeCompare(String(b.pickup_datetime ?? ''))),
    [myJobs],
  );

  const currentJob = activeJobs[0] ?? upcomingJobs[0] ?? null;
  const currentStatus = currentJob
    ? canonicalJobStatus(currentJob.current_status, currentJob.status)
    : null;
  const currentAction = currentStatus
    ? ACTIONS[currentStatus] ?? {
        label: 'Open job',
        description: 'Continue this booking from the full job screen.',
        mode: 'open' as const,
      }
    : null;

  const loadCommercialSummary = useCallback(async () => {
    if (!ownerDriver || !isSupabaseConfigured) return;
    const sequence=++commercialRequestSequence.current;
    setCommercialSummaryLoading(true);
    setCommercialSummary(null);
    setCommercialSummaryError('');
    const token = readRouteAuthAccessToken();
    if (!token) {
      setCommercialSummaryError('Commercial summary session could not be verified.');
      setCommercialSummaryLoading(false);
      return;
    }
    try {
      const params = new URLSearchParams({ period: commercialPeriod });
      if (commercialPeriod === 'custom') {
        params.set('from', commercialFrom);
        params.set('to', commercialTo);
      }
      const response = await fetch(`/api/driver/dashboard/commercial-summary?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null) as (DriverCommercialSummary & { error?: string }) | null;
      if (!response.ok || !payload) throw new Error(payload?.error ?? 'Commercial summary could not be loaded.');
      if(sequence!==commercialRequestSequence.current)return;
      setCommercialSummary(payload);
    } catch (reason) {
      if(sequence!==commercialRequestSequence.current)return;
      setCommercialSummary(null);
      setCommercialSummaryError(reason instanceof Error ? reason.message : 'Commercial summary could not be loaded.');
    } finally {
      if(sequence===commercialRequestSequence.current)setCommercialSummaryLoading(false);
    }
  }, [commercialFrom, commercialPeriod, commercialTo, ownerDriver]);

  const loadDashboardMemberNames = useCallback(async () => {
    if (!ownerDriver || !isSupabaseConfigured) return;
    const token = readRouteAuthAccessToken();
    if (!token) {
      setMemberNameByJob({});
      return;
    }

    try {
      const response = await fetch('/api/driver/diary/company-names', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null) as {
        members?: Array<{ jobId: string; name: string | null }>;
      } | null;
      if (!response.ok || !payload?.members) {
        setMemberNameByJob({});
        return;
      }
      setMemberNameByJob(Object.fromEntries(
        payload.members
          .filter((row) => row.name)
          .map((row) => [row.jobId, row.name as string]),
      ));
    } catch {
      setMemberNameByJob({});
    }
  }, [ownerDriver]);

  const latestBookings = useMemo(
    () => [...myJobs]
      .sort((a, b) => String(b.updated_at ?? b.created_at ?? "").localeCompare(String(a.updated_at ?? a.created_at ?? "")))
      .slice(0, 4),
    [myJobs],
  );


  const loadDriverContext = useCallback(async () => {
    const driverId = user?.driverId?.trim() ?? '';
    if (!driverId || !isSupabaseConfigured) {
      setProfile(null);
      setVehicle(null);
      setContextError(driverId ? 'Driver context is unavailable.' : 'Driver profile is not available for this account.');
      setContextLoading(false);
      return;
    }

    setContextLoading(true);
    setContextError('');

    const profilePromise = supabase
      .from('drivers')
      .select('availability_status, status, future_position, future_position_date')
      .eq('id', driverId)
      .maybeSingle();

    const vehiclePromise = (async () => {
      const token = readRouteAuthAccessToken();
      if (!token) return { vehicle: null as DriverVehicle | null, error: 'Vehicle session could not be verified.' };

      try {
        const response = await fetch('/api/driver/vehicles', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const payload = await response.json().catch(() => ({})) as {
          vehicles?: DriverVehicle[];
          canonicalVehicleId?: string | null;
          error?: string;
        };

        if (!response.ok) {
          return { vehicle: null as DriverVehicle | null, error: payload.error || 'Active vehicle could not be loaded.' };
        }

        const vehicles = payload.vehicles ?? [];
        const activeVehicle = payload.canonicalVehicleId
          ? vehicles.find((candidate) => candidate.id === payload.canonicalVehicleId) ?? null
          : null;

        return { vehicle: activeVehicle, error: null as string | null };
      } catch {
        return { vehicle: null as DriverVehicle | null, error: 'Active vehicle could not be loaded.' };
      }
    })();

    const [profileResult, vehicleResult] = await Promise.all([profilePromise, vehiclePromise]);

    if (profileResult.error) {
      setProfile(null);
      setContextError('Availability could not be loaded.');
    } else {
      setProfile((profileResult.data as DriverProfile | null) ?? null);
    }

    if (vehicleResult.error) {
      setVehicle(null);
      setContextError((current) => current || vehicleResult.error || 'Active vehicle could not be loaded.');
    } else {
      setVehicle(vehicleResult.vehicle);
    }

    setContextLoading(false);
  }, [user?.driverId]);

  useEffect(() => {
    void loadDriverContext();
  }, [loadDriverContext]);

  useEffect(() => {
    if (ownerDriver) {
      void loadCommercialSummary();
      void loadDashboardMemberNames();
    }
  }, [loadCommercialSummary, loadDashboardMemberNames, ownerDriver]);

  const refreshDashboard = async () => {
    const tasks: Promise<unknown>[] = [data.refresh(), loadDriverContext()];
    if (ownerDriver) {
      tasks.push(loadCommercialSummary());
      tasks.push(loadDashboardMemberNames());
    }
    await Promise.all(tasks);
  };

  const requestJobCancellation = async (jobId: string) => {
    const rawReason = window.prompt('Reason for declining this booking (minimum 5 characters):');
    if (rawReason === null) return;
    const reason = rawReason.trim();
    if (reason.length < 5) {
      setTransitionError('A cancellation reason of at least 5 characters is required.');
      return;
    }

    setDecliningJobId(jobId);
    setTransitionError('');
    setTransitionMessage('');

    try {
      let token = readRouteAuthAccessToken();
      if (!token) {
        const refreshed = await supabase.auth.refreshSession();
        token = refreshed.data.session?.access_token ?? null;
      }
      if (!token) throw new Error('Your session has expired. Sign in again.');

      const response = await fetch(`/api/driver/jobs/${encodeURIComponent(jobId)}/cancellation`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? 'Cancellation could not be requested.');

      setTransitionMessage('Cancellation request submitted.');
      await data.refresh();
    } catch (reasonValue) {
      setTransitionError(reasonValue instanceof Error ? reasonValue.message : 'Cancellation could not be requested.');
    } finally {
      setDecliningJobId(null);
    }
  };

  const runCurrentAction = async () => {
    if (!currentJob || !currentAction || !currentStatus) return;

    if (currentAction.mode === 'open') {
      router.push(`/driver/jobs/${currentJob.id}`);
      return;
    }

    const driverId = user?.driverId?.trim() ?? '';
    const nextStatus = nextDriverExecutionStatus(currentStatus);
    if (!driverId || !nextStatus) {
      setTransitionError('Open the full job to continue this lifecycle step.');
      return;
    }

    setTransitioningJobId(currentJob.id);
    setTransitionError('');
    setTransitionMessage('');

    const { error } = await supabase.rpc('driver_update_job_status_atomic', {
      p_driver_id: driverId,
      p_job_id: currentJob.id,
      p_next_status: nextStatus,
      p_driver_notes: null,
    });

    if (error) {
      setTransitionError('The job status could not be updated here. Open the full job and retry.');
    } else {
      setTransitionMessage(`Job updated: ${humanize(nextStatus)}.`);
      await data.refresh();
    }

    setTransitioningJobId(null);
  };

  const jobsDataset = data.datasets.jobs;
  // Company Driver's actual /driver page now uses the original Hercules
  // hierarchy. The existing authenticated transition/cancellation handlers
  // and assignment filter above remain unchanged.
  if (workspaceRole === 'driver') {
    return <HerculesDriverDashboard
      jobs={myJobs} current={currentJob}
      metricUnavailable={jobsDataset.availability !== 'available' || jobsDataset.partialData || jobsDataset.limitedData}
      refresh={()=>void refreshDashboard()} loading={data.loading||contextLoading}
      alerts={<>{data.error?<AlertBanner tone="danger">{data.error}</AlertBanner>:null}{contextError?<AlertBanner tone="warning">{contextError}</AlertBanner>:null}{transitionError?<AlertBanner tone="danger">{transitionError}</AlertBanner>:null}{transitionMessage?<AlertBanner tone="success">{transitionMessage}</AlertBanner>:null}</>}
      currentAction={currentJob&&currentAction?<div className="flex flex-wrap items-center gap-3">
        <ActionButton tone="success" disabled={transitioningJobId===currentJob.id||decliningJobId===currentJob.id} onClick={()=>void runCurrentAction()}>{transitioningJobId===currentJob.id?'Saving…':currentAction.label}</ActionButton>
        {currentStatus!=null&&['allocated','accepted'].includes(currentStatus)?<ActionButton tone="secondary" disabled={decliningJobId===currentJob.id||transitioningJobId===currentJob.id} onClick={()=>void requestJobCancellation(currentJob.id)}>{decliningJobId===currentJob.id?'Sending…':'Decline'}</ActionButton>:null}
        <span className="text-xs text-muted-foreground">{currentAction.description}</span>
      </div>:null}
      readiness={<div className="hercules-role-links">
        <ActionButton tone="secondary" onClick={()=>router.push('/driver/availability')}>Availability: {humanize(profile?.availability_status)}{profile?.status?' · '+humanize(profile.status):''}</ActionButton>
        <ActionButton tone="secondary" onClick={()=>router.push('/driver/vehicles')}>Vehicle: {vehicle?.reg_plate?vehicle.reg_plate+' · '+vehicleLabel(vehicle.type):'Not assigned'}</ActionButton>
        <ActionButton tone="secondary" onClick={()=>router.push('/driver/documents')}>Documents</ActionButton>
      </div>}
      additional={commercialAccess?<div className="hercules-role-links">{[['Find Loads','/driver/loads'],['My Quotes','/driver/quotes'],['Won Work','/driver/won-work'],["Who's Nearby",'/driver/nearby'],['Return Journeys','/driver/returns']].map(([label,href])=><ActionButton key={href} tone="secondary" onClick={()=>router.push(href)}>{label}</ActionButton>)}</div>:null}
    />;
  }
  if (ownerDriver) {
    const bidsKnown = Boolean(user?.id) && data.surface === 'driver' && data.datasets.bids.availability === 'available' && !data.datasets.bids.partialData && !data.datasets.bids.limitedData;
    // The existing driver data query is already constrained by bidder_user_id; its projection omits bidder IDs.
    const personalBids = bidsKnown ? data.bids : [];
    return <HerculesOwnerDriverDashboard
      jobs={myJobs} activeJobs={activeJobs} upcomingJobs={upcomingJobs} latestBookings={latestBookings}
      bids={personalBids} bidsKnown={bidsKnown} jobsKnown={jobsDataset.availability === 'available' && !jobsDataset.partialData && !jobsDataset.limitedData}
      loading={data.loading || contextLoading} refresh={()=>void refreshDashboard()}
      summary={commercialSummary} summaryLoading={commercialSummaryLoading} memberNames={memberNameByJob}
      availability={humanize(profile?.availability_status)} futurePosition={profile?.future_position??null} futurePositionDate={profile?.future_position_date??null}
      vehicle={vehicle?.reg_plate ? vehicle.reg_plate+' · '+vehicleLabel(vehicle.type) : 'Not assigned'}
      alerts={<>{data.error?<AlertBanner tone="danger">{data.error}</AlertBanner>:null}{contextError?<AlertBanner tone="warning">{contextError}</AlertBanner>:null}{transitionError?<AlertBanner tone="danger">{transitionError}</AlertBanner>:null}{transitionMessage?<AlertBanner tone="success">{transitionMessage}</AlertBanner>:null}{commercialSummaryError?<AlertBanner tone="warning">{commercialSummaryError}</AlertBanner>:null}</>}
      commercialControls={<div className="flex flex-wrap items-center gap-2"><label className="text-sm">Income period <select className="rounded-lg border bg-card p-2" aria-label="Income period" value={commercialPeriod} onChange={event=>setCommercialPeriod(event.target.value as 'today'|'7d'|'30d'|'all'|'custom')}><option value="today">Today</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="all">All time</option><option value="custom">Select dates</option></select></label>{commercialPeriod==='custom'&&<><label>From <input className="rounded-lg border p-2" type="date" value={commercialFrom} onChange={event=>setCommercialFrom(event.target.value)}/></label><label>To <input className="rounded-lg border p-2" type="date" value={commercialTo} onChange={event=>setCommercialTo(event.target.value)}/></label></>}</div>}
    />;
  }

  return (
    <div className="driver-reference-dashboard driver-prototype-dashboard driver-exact-prototype">
      <DriverWorkspaceShell
        personaLabel={ownerDriver ? 'Owner-driver workspace' : 'Driver workspace'}
        hideHeader
        driverName="Today"
      >
        {ownerDriver && <HerculesPageHeader eyebrow={ownerDriver ? 'Owner Driver workspace' : 'Company Driver workspace'} title="Driver Dashboard" description="Current assignment, next booking and driver readiness." />}
        {data.error ? <AlertBanner tone="danger">{data.error}</AlertBanner> : null}
        {contextError ? <AlertBanner tone="warning">{contextError}</AlertBanner> : null}
        {transitionError ? <AlertBanner tone="danger">{transitionError}</AlertBanner> : null}
        {transitionMessage ? <AlertBanner tone="success">{transitionMessage}</AlertBanner> : null}

        {commercialAccess && !ownerDriver ? (
          <section className="driver-dashboard-register">
            <div className="driver-dashboard-register__head">
              <div>
                <strong>Commercial tools</strong>
                <span>Visible only where commercial bidding authority is enabled</span>
              </div>
            </div>
            <div className="driver-dashboard-register__body">
              <div className="driver-action-grid">
                <ActionButton tone="secondary" onClick={() => router.push('/driver/loads')}>Find Loads</ActionButton>
                <ActionButton tone="secondary" onClick={() => router.push('/driver/quotes')}>My Quotes</ActionButton>
                <ActionButton tone="secondary" onClick={() => router.push('/driver/won-work')}>Won Work</ActionButton>
                <ActionButton tone="secondary" onClick={() => router.push('/driver/nearby')}>Who's Nearby</ActionButton>
                <ActionButton tone="secondary" onClick={() => router.push('/driver/returns')}>Return Journeys</ActionButton>
              </div>
            </div>
          </section>
        ) : null}

      </DriverWorkspaceShell>
    </div>
  );
}

export default function DriverDashboard(){
  const { user } = useAuth();
  const workspace = resolveWorkspaceRole(user);
  if (workspace === 'owner_driver' || workspace === 'driver') return <DriverDashboardContent/>;
  return <MasterWorkspace role="Company Driver" authenticated dashboard={<DriverDashboardContent/>}/>;
}

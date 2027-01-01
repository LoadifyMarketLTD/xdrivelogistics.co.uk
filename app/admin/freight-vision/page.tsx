'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HerculesTracking from '../../components/workspace/hercules/tracking';
import FleetPositionMap, { type FleetMapPoint } from '../fleet/FleetPositionMap';
import { useCompanyWorkspaceData, type WorkspaceJob, type WorkspaceLocation } from '../../components/workspace/useCompanyWorkspaceData';
import { useOperationsIntelligence, type OperationsJobDetail, type OperationsTrackingEvent } from '../../components/workspace/useOperationsIntelligence';
import {useAuth} from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import {hasFreshFreightPosition,freightReferenceMatches,freightDeliveryTargetPassed} from '../../components/workspace/companyAdminFreightVision';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import { Clock, ListChecks, MapPinOff, PauseCircle, TimerOff, TriangleAlert } from 'lucide-react';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { Button, buttonVariants } from '../../components/workspace/hercules/original/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '../../components/workspace/hercules/original/components/ui/empty';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/workspace/hercules/original/components/ui/tabs';

type TrackingState = 'on_time' | 'behind_eta' | 'late' | 'not_tracking' | 'not_started';

const ACTIVE = new Set([
  'awarded', 'allocated', 'accepted', 'on_my_way', 'on_my_way_to_pickup', 'on_site_pickup', 'loaded',
  'collected', 'in_transit', 'on_my_way_to_delivery', 'on_site_delivery',
]);
const PICKUP_PROGRESS = new Set(['on_my_way', 'on_my_way_to_pickup', 'on_site_pickup', 'loaded', 'collected', 'in_transit', 'on_my_way_to_delivery', 'on_site_delivery']);
const DELIVERY_PROGRESS = new Set(['in_transit', 'on_my_way_to_delivery', 'on_site_delivery']);

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

const stateLabel: Record<TrackingState, string> = {
  on_time: 'On time',
  behind_eta: 'Behind ETA',
  late: 'Late',
  not_tracking: 'Not tracking',
  not_started: 'Not started',
};

function timeValue(value: string | null | undefined) {
  if (!value) return Number.NaN;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function operationalState(job: WorkspaceJob, locationTimestamp: string | null): TrackingState {
  const now = Date.now();
  const status = String(job.current_status ?? job.status ?? '').toLowerCase();
  const pickupTime = timeValue(job.pickup_datetime);
  const deliveryTime = timeValue(job.delivery_datetime);
  const pickupStarted = PICKUP_PROGRESS.has(status);

  if (!pickupStarted) {
    if (Number.isFinite(pickupTime)) {
      const minutesToPickup = (pickupTime - now) / 60_000;
      if (pickupTime <= now || (minutesToPickup >= 0 && minutesToPickup <= 30)) return 'behind_eta';
    }
    return 'not_started';
  }

  const locationTime = timeValue(locationTimestamp);
  const fresh = Number.isFinite(locationTime) && now - locationTime <= 20 * 60_000;
  if (!fresh) return 'not_tracking';

  if (Number.isFinite(deliveryTime) && now > deliveryTime && status !== 'on_site_delivery') return 'late';

  if (Number.isFinite(deliveryTime)) {
    const minutesToDelivery = (deliveryTime - now) / 60_000;
    if (minutesToDelivery <= 30 && minutesToDelivery >= 0 && !DELIVERY_PROGRESS.has(status)) return 'behind_eta';
  }

  return 'on_time';
}

function exceptionReason(job: WorkspaceJob, state: TrackingState) {
  const now = Date.now();
  const status = String(job.current_status ?? job.status ?? '').toLowerCase();
  const pickupTime = timeValue(job.pickup_datetime);
  const deliveryTime = timeValue(job.delivery_datetime);

  if (state === 'not_started') {
    return Number.isFinite(pickupTime)
      ? `Execution has not started. Planned pickup is ${when(job.pickup_datetime)}.`
      : 'Execution has not started and no pickup target is recorded.';
  }
  if (state === 'not_tracking') return 'Execution has started but no fresh driver location has been received in the last 20 minutes.';
  if (state === 'late') return `Delivery target passed ${when(job.delivery_datetime)} while the job remains ${status.replaceAll('_', ' ')}.`;
  if (state === 'behind_eta') {
    if (Number.isFinite(pickupTime) && !PICKUP_PROGRESS.has(status)) {
      const minutes = Math.max(0, Math.round((pickupTime - now) / 60_000));
      return pickupTime <= now ? 'Pickup target has passed before pickup progress was recorded.' : `Pickup target is due in ${minutes} minute(s) without pickup progress.`;
    }
    if (Number.isFinite(deliveryTime) && !DELIVERY_PROGRESS.has(status)) {
      const minutes = Math.max(0, Math.round((deliveryTime - now) / 60_000));
      return `Delivery target is due in ${minutes} minute(s) but the job has not reached delivery transit status.`;
    }
    return 'Schedule-risk signal detected from the current job phase and planned timestamps.';
  }
  return 'Fresh tracking received and no schedule-risk rule is currently triggered.';
}

function toneForState(state: TrackingState) {
  if (state === 'on_time') return 'success';
  if (state === 'behind_eta') return 'warning';
  if (state === 'late') return 'danger';
  if (state === 'not_started') return 'info';
  return 'neutral';
}

function contactLine(detail: OperationsJobDetail | null) {
  const contacts = [
    detail?.collectionContactName && `Collection: ${detail.collectionContactName}`,
    detail?.deliveryContactName && `Delivery: ${detail.deliveryContactName}`,
    detail?.clientName && `Customer: ${detail.clientName}`,
  ].filter(Boolean);
  return contacts.length ? contacts.join(' · ') : 'No operational contact names recorded.';
}

export default function FreightVisionPage() {
  const data = useCompanyWorkspaceData();
  const {user}=useAuth();
  const companyAdmin=(user?.workspaceRole??resolveWorkspaceRole(user))==='company_admin';
  const intelligence = useOperationsIntelligence(data.companyId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetJobId = searchParams.get('jobId');
  const appliedTarget=useRef<string|null>(null);
  const [referenceFilter,setReferenceFilter]=useState(targetJobId??'');
  const [pickupFilter, setPickupFilter] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [view, setView] = useState<'all_in_progress' | 'live_tracked'>('all_in_progress');
  const [stateFilter, setStateFilter] = useState<'all' | TrackingState>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const refreshWorkspace = data.refresh;
  const refreshIntelligence = intelligence.refresh;

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshWorkspace(), refreshIntelligence()]);
  }, [refreshIntelligence, refreshWorkspace]);

  const latestLocations = useMemo(() => {
    const map = new Map<string, WorkspaceLocation>();
    for (const location of data.locations) {
      const current = map.get(location.driver_id);
      const currentTime = current ? new Date(current.recorded_at ?? current.updated_at ?? 0).getTime() : 0;
      const nextTime = new Date(location.recorded_at ?? location.updated_at ?? 0).getTime();
      if (!current || nextTime >= currentTime) map.set(location.driver_id, location);
    }
    return map;
  }, [data.locations]);

  const activeJobs = useMemo(() => data.jobs.filter((job) => ACTIVE.has(String(job.current_status ?? job.status ?? '').toLowerCase())), [data.jobs]);

  const rows = useMemo(() => activeJobs.map((job) => {
    const driver = data.drivers.find((item) => item.id === job.assigned_driver_id) ?? null;
    const vehicle = data.vehicles.find((item) => item.assigned_driver_id === job.assigned_driver_id) ?? null;
    const location = job.assigned_driver_id ? latestLocations.get(job.assigned_driver_id) ?? null : null;
    const locationTimestamp = location?.recorded_at ?? location?.updated_at ?? null;
    const freshTracking=hasFreshFreightPosition(location);
    const state = companyAdmin&&freightDeliveryTargetPassed(job)?'late':operationalState(job,companyAdmin&&!freshTracking?null:locationTimestamp);
    const detail = intelligence.jobDetailById.get(job.id) ?? null;
    const events = intelligence.eventsByJob.get(job.id) ?? [];
    return { job, driver, vehicle, location, locationTimestamp, freshTracking, state, detail, events, reason: exceptionReason(job, state) };
  }), [activeJobs, data.drivers, data.vehicles, intelligence.eventsByJob, intelligence.jobDetailById, latestLocations,companyAdmin]);

  const filtered = useMemo(() => {
    const pickupNeedle = pickupFilter.trim().toLowerCase();
    const deliveryNeedle = deliveryFilter.trim().toLowerCase();
    return rows.filter(({ job, state, freshTracking }) => {
      if(companyAdmin&&!freightReferenceMatches(job,referenceFilter))return false;
      const pickup = `${job.pickup_location ?? ''} ${job.pickup_postcode ?? ''}`.toLowerCase();
      const delivery = `${job.delivery_location ?? ''} ${job.delivery_postcode ?? ''}`.toLowerCase();
      const status = String(job.current_status ?? job.status ?? '').toLowerCase();
      if (pickupNeedle && !pickup.includes(pickupNeedle)) return false;
      if (deliveryNeedle && !delivery.includes(deliveryNeedle)) return false;
      if (view === 'live_tracked' && (companyAdmin?!freshTracking:state === 'not_tracking')) return false;
      if (stateFilter !== 'all' && state !== stateFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });
  }, [deliveryFilter, pickupFilter, rows, stateFilter, statusFilter, view,companyAdmin,referenceFilter]);

  const points = useMemo<FleetMapPoint[]>(() => filtered.flatMap(({ job, driver, location, state, freshTracking }) => {
    if (!driver || !location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return [];
    if(companyAdmin&&(Math.abs(location.lat)>90||Math.abs(location.lng)>180))return [];
    return [{
      driverId: driver.id,
      driverName: driver.display_name ?? driver.email ?? 'Driver',
      lat: location.lat,
      lng: location.lng,
      jobId: job.id,
      timestamp: location.recorded_at ?? location.updated_at,
      stale: companyAdmin?!freshTracking:state === 'not_tracking',
    }];
  }), [filtered,companyAdmin]);

  useEffect(() => {
    if (!targetJobId){appliedTarget.current=null;return;}
    if(companyAdmin&&appliedTarget.current===targetJobId)return;
    const target = rows.find((row) => row.job.id === targetJobId);
    if (!target) return;
    setPickupFilter('');
    if(companyAdmin){appliedTarget.current=targetJobId;setReferenceFilter(targetJobId);}
    setDeliveryFilter('');
    setStateFilter('all');
    setStatusFilter('all');
    setSelectedJobId(targetJobId);
    setSelectedDriverId(target.driver?.id ?? null);
  }, [rows, targetJobId,companyAdmin]);

  const statuses = useMemo(() => [...new Set(activeJobs.map((job) => String(job.current_status ?? job.status ?? '').toLowerCase()).filter(Boolean))].sort(), [activeJobs]);
  const count = (state: TrackingState) => rows.filter((row) => row.state === state).length;
  const selected = selectedJobId ? rows.find((row) => row.job.id === selectedJobId) ?? null : null;
  const trackingSignals = [
    { state: 'all', label: 'Active jobs', value: rows.length, hint: 'All execution work', tone: 'primary', Icon: ListChecks },
    { state: 'on_time', label: 'On time', value: count('on_time'), hint: 'Fresh / no risk', tone: 'success', Icon: Clock },
    { state: 'behind_eta', label: 'Behind ETA', value: count('behind_eta'), hint: 'Schedule risk', tone: 'warning', Icon: TriangleAlert },
    { state: 'late', label: 'Late', value: count('late'), hint: 'Target passed', tone: 'danger', Icon: TimerOff },
    { state: 'not_tracking', label: 'Not tracking', value: count('not_tracking'), hint: '>20m position gap', tone: 'warning', Icon: MapPinOff },
    { state: 'not_started', label: 'Not started', value: count('not_started'), hint: 'Execution pending', tone: 'neutral', Icon: PauseCircle },
  ] as const;

  const toTrackingRow=(row:typeof rows[number])=>({job:row.job,vehicle:row.vehicle?.reg_plate??null,delayed:row.state==='late',detail:row.reason});
  const timelineColumns: Column<OperationsTrackingEvent & { key: string }>[] = [
    { key: 'time', header: 'Time', cell: event => when(event.createdAt) },
    { key: 'event', header: 'Event', cell: event => <strong>{event.eventType.replaceAll('_', ' ')}</strong> },
    { key: 'message', header: 'Message', cell: event => event.message ?? 'Operational status update' },
  ];
  const exceptionColumns: Column<typeof rows[number]>[] = [
    { key: 'job', header: 'Job / route', cell: ({ job }) => <>
      <strong className="block">{job.pickup_location ?? job.pickup_postcode ?? 'Pickup'} → {job.delivery_location ?? job.delivery_postcode ?? 'Delivery'}</strong>
      <span className="text-muted-foreground">{companyAdmin ? job.booking_reference || job.load_reference || job.id : '#'+job.id.slice(0,8).toUpperCase()} · {(job.current_status ?? job.status).replaceAll('_', ' ')}</span>
    </> },
    { key: 'resource', header: 'Driver / vehicle', cell: ({ driver, vehicle }) => <>
      <span className="block">{driver?.display_name ?? driver?.email ?? 'Not assigned'}</span>
      <span className="block text-muted-foreground">{vehicle?.reg_plate ?? vehicle?.type?.replaceAll('_', ' ') ?? 'Vehicle not linked'}</span>
      {driver ? <StatusBadge tone={driver.availability_status === 'available' ? 'success' : driver.availability_status === 'busy' ? 'warning' : 'neutral'}>{driver.availability_status ?? (companyAdmin?'Not supplied':'offline')}</StatusBadge> : null}
    </> },
    { key: 'targets', header: 'Targets', cell: ({ job }) => <><span className="block">PU {when(job.pickup_datetime)}</span><span className="text-muted-foreground">DEL {when(job.delivery_datetime)}</span></> },
    { key: 'tracking', header: 'Tracking', cell: ({ state, reason, location, driver, locationTimestamp }) => <>
      <StatusBadge tone={toneForState(state)}>{stateLabel[state]}</StatusBadge>
      <span className="block max-w-60 text-muted-foreground">{reason}</span>
      {location ? <Button variant="ghost" onClick={() => setSelectedDriverId(driver?.id ?? null)}>Position {when(locationTimestamp)}</Button> : null}
    </> },
    { key: 'event', header: 'Latest event', cell: ({ events }) => events[0] ? <>
      <strong className="block">{events[0].eventType.replaceAll('_', ' ')}</strong>
      <span className="text-muted-foreground">{events[0].message ?? 'Operational status update'} · {when(events[0].createdAt)}</span>
    </> : <span className="text-muted-foreground">No timeline event</span> },
    { key: 'actions', header: 'Action', cell: ({ job, driver }) => <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setSelectedJobId(job.id)}>Inspect</Button>
      <Button variant="secondary" onClick={() => router.push(`/admin/jobs/${job.id}`)}>Open job</Button>
      <Button variant="secondary" onClick={() => router.push(`/admin/diary?job=${encodeURIComponent(job.id)}`)}>Diary</Button>
      <Button variant="secondary" onClick={() => router.push(`/job-replay/${job.id}`)}>Replay</Button>
      <Button variant="secondary" onClick={() => router.push(`/admin/messages?jobId=${encodeURIComponent(job.id)}`)}>Message</Button>
      {driver?.phone ? <a className={buttonVariants({ variant: 'secondary' })} href={`tel:${driver.phone.replace(/\s+/g, '')}`}>Call driver</a> : null}
    </div> },
  ];
  const clearFilters = () => {
    setPickupFilter('');
    setDeliveryFilter('');
    setStateFilter('all');
    setStatusFilter('all');
  };

  return <HerculesTracking
    description="Active jobs, live driver positions and recorded schedule risks. Behind ETA is a schedule-risk rule, not a traffic-predicted ETA."
    meta={<span>{intelligence.generatedAt ? 'Intelligence updated '+when(intelligence.generatedAt) : 'Operational data'} · Visible-only background refresh</span>}
    rows={filtered.map(toTrackingRow)}
    allRows={rows.map(toTrackingRow)}
    available={!data.loading && data.datasets.jobs.availability === 'available' && !data.datasets.jobs.partialData && !data.datasets.jobs.limitedData}
    loading={data.loading || intelligence.loading}
    error={data.error}
    search={referenceFilter}
    onSearch={setReferenceFilter}
    onRefresh={() => void refreshAll()}
    selected={selectedJobId}
    onOpen={id => {
      const row = rows.find(item => item.job.id === id);
      if (!row) return;
      setSelectedJobId(selectedJobId === id ? null : id);
      setSelectedDriverId(row.driver?.id ?? null);
    }}
    renderDetails={id => selected?.job.id === id ? (
      <Panel
        title={`Operational timeline · ${selected.job.id.slice(0, 8).toUpperCase()}`}
        description={`${selected.job.pickup_location ?? selected.job.pickup_postcode ?? 'Pickup'} → ${selected.job.delivery_location ?? selected.job.delivery_postcode ?? 'Delivery'}`}
        actions={<><Button variant="secondary" onClick={() => setSelectedJobId(null)}>Close</Button><Button variant="secondary" onClick={() => router.push(`/admin/jobs/${selected.job.id}`)}>Open full job</Button></>}
      >
        <div className="grid gap-3 p-4 lg:grid-cols-3">
          <Panel title="Operational signal" bodyClassName="space-y-2 p-4"><StatusBadge tone={toneForState(selected.state)}>{stateLabel[selected.state]}</StatusBadge><p>{selected.reason}</p></Panel>
          <Panel title="Planned targets" bodyClassName="p-4"><p>Pickup: {when(selected.job.pickup_datetime)}{selected.detail?.pickupTimeSlot ? ` · ${selected.detail.pickupTimeSlot}` : ''}</p><p>Delivery: {when(selected.job.delivery_datetime)}{selected.detail?.deliveryTimeSlot ? ` · ${selected.detail.deliveryTimeSlot}` : ''}</p></Panel>
          <Panel title="Contacts" bodyClassName="p-4"><p>{contactLine(selected.detail)}</p><p>Collection: {selected.detail?.collectionContactPhone ?? 'No phone'}</p><p>Delivery: {selected.detail?.deliveryContactPhone ?? 'No phone'}</p></Panel>
        </div>
        <DataTable columns={timelineColumns} rows={selected.events.slice(0, 30).map((event, index) => ({ ...event, key: event.id ?? `event-${index}` }))} rowKey={event => event.key} pageSize={30}
          emptyTitle="No tracking timeline is available for this job"
          emptyDescription={intelligence.capabilities.trackingTimeline === 'unavailable' ? 'The tracking timeline capability is temporarily unavailable.' : 'Timeline events will appear as operational milestones are recorded.'} />
      </Panel>
    ) : null}
  >
    <details className="min-w-0 rounded-lg border bg-card" data-hercules-tracking-supplement>
      <summary className="cursor-pointer break-words px-4 py-3 text-sm font-medium hover:bg-muted/50">Freight Vision — live map, exception register and advanced filters</summary>
      <div className="grid gap-4 p-4">
        {intelligence.error && <Alert>{intelligence.error}</Alert>}
        {intelligence.partial && <Alert>Some timeline or contact intelligence is temporarily unavailable. Core jobs and live tracking remain visible.</Alert>}
        <Panel title="Search Panel" bodyClassName="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
          <label>Load ID / ref<Input value={companyAdmin ? referenceFilter : targetJobId ?? ''} readOnly={!companyAdmin} onChange={event => setReferenceFilter(event.target.value)} placeholder="Job reference" /></label>
          <label>Pickup<Input value={pickupFilter} onChange={event => setPickupFilter(event.target.value)} placeholder="Town / postcode" /></label>
          <label>Delivery<Input value={deliveryFilter} onChange={event => setDeliveryFilter(event.target.value)} placeholder="Town / postcode" /></label>
          <label>ETA / tracking<NativeSelect value={stateFilter} onChange={event => setStateFilter(event.target.value as 'all' | TrackingState)}><NativeSelectOption value="all">All states</NativeSelectOption>{Object.entries(stateLabel).map(([state, label]) => <NativeSelectOption key={state} value={state}>{label}</NativeSelectOption>)}</NativeSelect></label>
          <label>Job status<NativeSelect value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><NativeSelectOption value="all">All active statuses</NativeSelectOption>{statuses.map(status => <NativeSelectOption key={status} value={status}>{status.replaceAll('_', ' ')}</NativeSelectOption>)}</NativeSelect></label>
          <div className="flex flex-wrap items-end gap-2">
            {companyAdmin ? <p role="status">Filters apply to the current authorised job register.</p> : <Button onClick={clearFilters}>Search</Button>}
            <Button variant="secondary" onClick={() => { setReferenceFilter(''); clearFilters(); }}>Clear</Button>
            <Button variant="secondary" onClick={() => void refreshAll()} disabled={data.loading || intelligence.loading}>{data.loading || intelligence.loading ? 'Refreshing…' : 'Refresh'}</Button>
          </div>
        </Panel>
        <Tabs value={view} onValueChange={value => { if (value === 'all_in_progress' || value === 'live_tracked') setView(value); }}>
          <TabsList aria-label="Freight Vision views">
            <TabsTrigger value="all_in_progress">All In Progress</TabsTrigger>
            <TabsTrigger value="live_tracked">Live Tracked</TabsTrigger>
          </TabsList>
          <TabsContent value={view} className="grid gap-4">
            <div role="group" aria-label="Freight Vision operational states" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {trackingSignals.map(({ state, Icon, ...signal }) => <KpiCard valueWrap key={state} {...signal} iconContent={<Icon size={16} />} onSelect={() => setStateFilter(state)} selected={stateFilter === state} />)}
            </div>
            <Panel title="Live freight map" description={companyAdmin ? 'Green = fresh position. Red = stale position. Missing positions are listed in the register, not placed on the map.' : 'Green = fresh tracking. Red = location missing or older than 20 minutes.'}>
              {points.length > 0 ? <FleetPositionMap points={points} selectedDriverId={selectedDriverId} /> : (
                <Empty><EmptyHeader><EmptyTitle>No live positions for the current filter</EmptyTitle><EmptyDescription>Jobs remain visible in the register even when a driver is not tracking.</EmptyDescription></EmptyHeader></Empty>
              )}
            </Panel>
            <Panel title="Exception register" description={`${filtered.length} active job(s) in the current view.`}>
              <DataTable columns={exceptionColumns} rows={filtered} rowKey={row => row.job.id}
                emptyTitle="No active jobs match the current filters" emptyDescription="Clear one or more filters or refresh the operational data." />
            </Panel>
          </TabsContent>
        </Tabs>
      </div>
    </details>
  </HerculesTracking>;
}

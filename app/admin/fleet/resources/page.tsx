'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '../../../components/AuthContext';
import { useRouter } from 'next/navigation';
import { classifyWorkspaceJobStage } from '../../../../lib/jobs/workspaceJobStage';
import { supabase } from '../../../../lib/supabaseClient';
import { useCompanyWorkspaceData, type WorkspaceLocation } from '../../../components/workspace/useCompanyWorkspaceData';
import { useOperationsIntelligence } from '../../../components/workspace/useOperationsIntelligence';
import KpiCard from '../../../components/workspace/hercules/original/components/kpi-card';
import { CalendarClock, Megaphone, Navigation, TriangleAlert, Truck, Users } from 'lucide-react';
import OriginalDataTable from '../../../components/workspace/hercules/original/components/data-table';
import OriginalStatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Alert, AlertDescription } from '../../../components/workspace/hercules/original/components/ui/alert';
import type { ReactNode } from 'react';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import {Textarea} from '../../../components/workspace/hercules/original/components/ui/textarea';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

const toLocalDateTime = (value: string | null | undefined) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  const local = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

export default function FleetResourcesPage() {
  const {user}=useAuth();
  return <ScopedFleetResources key={JSON.stringify([user?.id,user?.companyId])} companyId={user?.companyId ?? null}/>;
}
function ScopedFleetResources({companyId}:{companyId:string|null}) {
  const raw = useCompanyWorkspaceData();
  const scopeReady = !!companyId && raw.companyId === companyId;
  const data = scopeReady ? raw : {...raw,companyId:null,drivers:[],vehicles:[],jobs:[],locations:[],vehicleDocuments:[],driverDocuments:[]};
  const intelligence = useOperationsIntelligence(data.companyId);
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('all');
  const [tracking, setTracking] = useState<'all' | 'live' | 'stale' | 'missing'>('all');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [futureDriverId, setFutureDriverId] = useState<string | null>(null);
  const [futurePositionDraft, setFuturePositionDraft] = useState('');
  const [futureDateDraft, setFutureDateDraft] = useState('');
  const [futureUntilDraft, setFutureUntilDraft] = useState('');
  const [futureNotesDraft, setFutureNotesDraft] = useState('');
  const [futureWorking, setFutureWorking] = useState(false);
  const [futureError, setFutureError] = useState('');
  const [futureNotice, setFutureNotice] = useState('');
  const [vehicleWorkingId, setVehicleWorkingId] = useState<string | null>(null);
  const [vehicleError, setVehicleError] = useState('');
  const [vehicleNotice, setVehicleNotice] = useState('');

  const refreshAll = async () => {
    await Promise.all([data.refresh(), intelligence.refresh()]);
  };

  const openFuturePosition = (driverId: string, position: string | null | undefined, date: string | null | undefined, until: string | null | undefined, notes: string | null | undefined) => {
    setFutureDriverId(driverId);
    setFuturePositionDraft(position ?? '');
    setFutureDateDraft(toLocalDateTime(date));
    setFutureUntilDraft(toLocalDateTime(until));
    setFutureNotesDraft(notes ?? '');
    setFutureError('');
    setFutureNotice('');
  };

  const saveFuturePosition = async () => {
    if (!scopeReady || !futureDriverId || !data.companyId || !data.drivers.some(driver=>driver.id===futureDriverId)) return;
    if (futurePositionDraft.trim().length > 160) {
      setFutureError('Future position must be 160 characters or fewer.');
      return;
    }
    const futureDate = futureDateDraft ? new Date(futureDateDraft) : null;
    const futureUntil = futureUntilDraft ? new Date(futureUntilDraft) : null;
    if (futureDate && (!Number.isFinite(futureDate.getTime()) || futureDate.getTime() <= Date.now())) {
      setFutureError('Future-position date/time must be in the future.');
      return;
    }
    if (futureUntil && (!Number.isFinite(futureUntil.getTime()) || futureUntil.getTime() <= Date.now())) {
      setFutureError('Future-position end date/time must be in the future.');
      return;
    }
    if (futureDate && futureUntil && futureUntil.getTime() <= futureDate.getTime()) {
      setFutureError('Future-position end must be after the start.');
      return;
    }
    setFutureWorking(true);
    setFutureError('');
    setFutureNotice('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setFutureError('Your session has expired. Sign in again.');
      setFutureWorking(false);
      return;
    }
    try {
      const response = await fetch(`/api/admin/drivers/${encodeURIComponent(futureDriverId)}/future-position`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: data.companyId,
          futurePosition: futurePositionDraft.trim() || null,
          futureDate: futureDate ? futureDate.toISOString() : null,
          futureUntil: futureUntil ? futureUntil.toISOString() : null,
          notes: futureNotesDraft.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Future position could not be updated.');
      setFutureNotice(futurePositionDraft.trim() ? 'Future position published.' : 'Future position cleared.');
      setFutureDriverId(null);
      await intelligence.refresh();
    } catch (reason) {
      setFutureError(reason instanceof Error ? reason.message : 'Future position could not be updated.');
    } finally {
      setFutureWorking(false);
    }
  };

  const updateVehicleAdvertising = async (vehicleId: string, state: 'none' | 'exchange' | 'partner') => {
    if (!scopeReady || !data.vehicles.some(vehicle=>vehicle.id===vehicleId)) return;
    setVehicleWorkingId(vehicleId);
    setVehicleError('');
    setVehicleNotice('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setVehicleError('Your session has expired. Sign in again.');
      setVehicleWorkingId(null);
      return;
    }
    try {
      const response = await fetch(`/api/admin/vehicles/${encodeURIComponent(vehicleId)}/advertising`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, reason: 'Updated from Fleet resources', metadata: { source: 'fleet_resources' } }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Vehicle advertising state could not be updated.');
      setVehicleNotice(`Vehicle advertising set to ${state}.`);
      await intelligence.refresh();
    } catch (reason) {
      setVehicleError(reason instanceof Error ? reason.message : 'Vehicle advertising state could not be updated.');
    } finally {
      setVehicleWorkingId(null);
    }
  };

  const updateNotifyWhenTracked = async (vehicleId: string, notifyWhenTracked: boolean) => {
    if (!scopeReady || !data.companyId || !data.vehicles.some(vehicle=>vehicle.id===vehicleId)) return;
    setVehicleWorkingId(vehicleId);
    setVehicleError('');
    setVehicleNotice('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setVehicleError('Your session has expired. Sign in again.');
      setVehicleWorkingId(null);
      return;
    }
    try {
      const response = await fetch(`/api/admin/vehicles/${encodeURIComponent(vehicleId)}/tracking-preferences`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: data.companyId, notifyWhenTracked }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Tracking notification preference could not be updated.');
      setVehicleNotice(notifyWhenTracked ? 'Tracking notification enabled.' : 'Tracking notification disabled.');
      await data.refresh();
    } catch (reason) {
      setVehicleError(reason instanceof Error ? reason.message : 'Tracking notification preference could not be updated.');
    } finally {
      setVehicleWorkingId(null);
    }
  };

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

  const resources = useMemo(() => data.drivers.map((driver) => {
    const vehicles = data.vehicles.filter((item) => item.assigned_driver_id === driver.id);
    const vehicle = vehicles.length === 1 ? vehicles[0] : null;
    const vehicleSignal = vehicles.length === 0
      ? 'No assigned vehicle'
      : vehicles.length > 1
        ? `${vehicles.length} assigned vehicles`
        : `${vehicle?.reg_plate ?? 'No reg'} · ${vehicle?.type?.replaceAll('_', ' ') ?? 'vehicle'}`;
    const location = latestLocations.get(driver.id) ?? null;
    const timestamp = location?.recorded_at ?? location?.updated_at ?? null;
    const timestampMs = timestamp ? new Date(timestamp).getTime() : Number.NaN;
    const trackingState: 'live' | 'stale' | 'missing' = !location ? 'missing' : !Number.isFinite(timestampMs) || Date.now() - timestampMs > 20 * 60_000 ? 'stale' : 'live';
    const assignedJobs = data.jobs.filter((job) => job.assigned_driver_id === driver.id);
    const currentJob = assignedJobs.find((job) => classifyWorkspaceJobStage(job) === 'in_progress') ?? null;
    const nextJob = assignedJobs
      .filter((job) =>
        job.id !== currentJob?.id
        && classifyWorkspaceJobStage(job) === 'allocated'
        && job.pickup_datetime
        && new Date(job.pickup_datetime).getTime() > Date.now()
      )
      .sort((a, b) => new Date(a.pickup_datetime ?? 0).getTime() - new Date(b.pickup_datetime ?? 0).getTime())[0] ?? null;
    const future = intelligence.futureByDriver.get(driver.id) ?? null;
    const returnJourney = intelligence.journeyByDriver.get(driver.id) ?? null;
    const advertising = vehicle ? intelligence.advertisingByVehicle.get(vehicle.id) ?? 'none' : 'none';
    const flags = [
      vehicles.length === 0 ? 'No vehicle assignment' : null,
      vehicles.length > 1 ? 'Multiple vehicle assignments' : null,
      trackingState === 'stale' ? 'Tracking stale' : null,
      trackingState === 'missing' ? 'Tracking missing' : null,
      driver.availability_status === 'available' && currentJob ? 'Availability conflict' : null,
    ].filter((value): value is string => Boolean(value));
    return {
      driver,
      vehicles,
      vehicle,
      vehicleSignal,
      location,
      timestamp,
      trackingState,
      currentJob,
      nextJob,
      future,
      returnJourney,
      advertising,
      flags,
    };
  }), [data.drivers, data.jobs, data.vehicles, intelligence.advertisingByVehicle, intelligence.futureByDriver, intelligence.journeyByDriver, latestLocations]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return resources.filter((row) => {
      const vehicleText = row.vehicles.map((vehicle) => `${vehicle.reg_plate ?? ''} ${vehicle.type ?? ''}`).join(' ');
      const text = `${row.driver.display_name ?? ''} ${row.driver.email ?? ''} ${vehicleText} ${row.future?.futurePosition ?? ''} ${row.returnJourney?.fromPostcode ?? ''} ${row.returnJourney?.toPostcode ?? ''} ${row.currentJob?.pickup_location ?? ''} ${row.nextJob?.pickup_location ?? ''}`.toLowerCase();
      if (needle && !text.includes(needle)) return false;
      if (availability !== 'all' && String(row.driver.availability_status ?? 'offline').toLowerCase() !== availability) return false;
      if (tracking !== 'all' && row.trackingState !== tracking) return false;
      if (attentionOnly && row.flags.length === 0) return false;
      return true;
    });
  }, [attentionOnly, availability, resources, search, tracking]);

  const unassignedVehicles = data.vehicles.filter((vehicle) => !vehicle.assigned_driver_id);
  const liveTracking = resources.filter((row) => row.trackingState === 'live').length;
  const advertised = data.vehicles.filter((vehicle) => (intelligence.advertisingByVehicle.get(vehicle.id) ?? 'none') !== 'none').length;
  const futureDeclared = resources.filter((row) => Boolean(row.future?.futurePosition || row.returnJourney)).length;
  const attentionCount = resources.filter((row) => row.flags.length > 0).length + unassignedVehicles.length;
  const availabilityValues = useMemo(() => [...new Set(data.drivers.map((driver) => String(driver.availability_status ?? 'offline').toLowerCase()))].sort(), [data.drivers]);

  const driversAvailable = scopeReady && data.datasets.drivers.availability === 'available';
  const vehiclesAvailable = scopeReady && data.datasets.vehicles.availability === 'available';
  const locationsAvailable = scopeReady && data.datasets.locations.availability === 'available';
  const intelligenceAvailable = !intelligence.error;
  // A null value renders the original KPI card's "Unavailable" state.
  const fleetSignals = [
    { label: 'Drivers', value: driversAvailable ? data.drivers.length : null, hint: 'Fleet roster', tone: 'primary' as const, Icon: Users },
    { label: 'Vehicles', value: vehiclesAvailable ? data.vehicles.length : null, hint: 'Fleet register', tone: 'primary' as const, Icon: Truck },
    { label: 'Live tracking', value: driversAvailable && locationsAvailable ? liveTracking : null, hint: 'Fresh positions', tone: 'success' as const, Icon: Navigation },
    { label: 'Advertised', value: vehiclesAvailable && intelligenceAvailable ? advertised : null, hint: 'Exchange / partner', tone: 'info' as const, Icon: Megaphone },
    { label: 'Future declared', value: driversAvailable && intelligenceAvailable ? futureDeclared : null, hint: 'Position / return journey', tone: 'accent' as const, Icon: CalendarClock },
    { label: 'Needs attention', value: driversAvailable && vehiclesAvailable && locationsAvailable ? attentionCount : null, hint: 'Local resource exceptions', tone: attentionCount ? 'danger' as const : 'success' as const, Icon: TriangleAlert },
  ];

  return (
    <div className="hercules-original-surface"><PageContainer><PageHeader
      title="Drivers & Vehicles"
      description={<>One consolidated fleet workspace for driver/vehicle relationships, availability, live tracking, future capacity and operational attention. {intelligence.generatedAt ? `Intelligence updated ${when(intelligence.generatedAt)}` : ''}</>}
      actions={<><Button type="button" onClick={() => router.push('/admin/vehicles')}>+ Add Vehicle</Button><Button variant="secondary" type="button" onClick={() => void refreshAll()} disabled={data.loading || intelligence.loading}>{data.loading || intelligence.loading ? 'Refreshing...' : 'Refresh'}</Button></>} />
      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-lg border bg-card p-3" aria-label="Drivers and vehicles workspace navigation">
          <div className="mb-3 text-sm font-semibold">Drivers &amp; Vehicles</div>
          <div className="flex flex-col gap-3">
            <Button variant="secondary" type="button" role="tab" aria-selected="true" data-active="true">Users / Drivers</Button>
            <Button variant="secondary" type="button" role="tab" aria-selected="false" data-active="false" onClick={() => router.push('/admin/vehicles')}>Company Vehicles</Button>
            <Button variant="secondary" type="button" role="tab" aria-selected="false" data-active="false" onClick={() => router.push('/admin/fleet/positions')}>Vehicle Tracking</Button>
            <Button variant="secondary" size="sm" onClick={() => void refreshAll()} disabled={data.loading || intelligence.loading}>{data.loading || intelligence.loading ? 'Refreshing…' : 'Refresh'}</Button>
          </div>
        </aside>

        <main style={{ minWidth: 0 }}>
      {data.error && <Alert><AlertDescription>{data.error}</AlertDescription></Alert>}
      {intelligence.error && <Alert><AlertDescription>{intelligence.error}</AlertDescription></Alert>}
      {futureError && <Alert variant="destructive"><AlertDescription>{futureError}</AlertDescription></Alert>}
      {futureNotice && <Alert><AlertDescription>{futureNotice}</AlertDescription></Alert>}
      {vehicleError && <Alert variant="destructive"><AlertDescription>{vehicleError}</AlertDescription></Alert>}
      {vehicleNotice && <Alert><AlertDescription>{vehicleNotice}</AlertDescription></Alert>}
      {intelligence.partial && (
        <Alert><AlertDescription>Some future-position, return-journey, advertising or timeline metadata is temporarily unavailable. Core fleet and tracking data remains visible.</AlertDescription></Alert>
      )}

      <div role="group" aria-label="Fleet resource signals" className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {fleetSignals.map(({ Icon, ...signal }) => <KpiCard key={signal.label} {...signal} value={signal.value === null ? null : String(signal.value)} icon={Icon} />)}
      </div>

      {futureDriverId ? (
        <Panel title="Future Position" description="Publish or clear this driver's future position on behalf of the company Fleet operation.">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">Position / area<Input  maxLength={160} value={futurePositionDraft} onChange={(event) => setFuturePositionDraft(event.target.value)} placeholder="Postcode, town or planned destination" /></label>
            <label className="grid gap-2 text-sm font-medium">Available from<Input  type="datetime-local" value={futureDateDraft} onChange={(event) => setFutureDateDraft(event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-medium">Available until<Input  type="datetime-local" value={futureUntilDraft} onChange={(event) => setFutureUntilDraft(event.target.value)} /></label>
            <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Capacity / timing notes<Textarea style={{ ...inputStyle, minHeight: 64, paddingTop: 7 }} maxLength={1000} value={futureNotesDraft} onChange={(event) => setFutureNotesDraft(event.target.value)} placeholder="Capacity, operating area, timing or vehicle notes" /></label>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 5, alignItems: 'center', justifyContent: 'flex-end' }}><Button variant="default" size="sm" disabled={futureWorking} onClick={() => void saveFuturePosition()}>{futureWorking ? 'Saving…' : 'Publish / Update'}</Button><Button variant="secondary" size="sm" disabled={futureWorking} onClick={() => { setFuturePositionDraft(''); setFutureDateDraft(''); setFutureUntilDraft(''); setFutureNotesDraft(''); }}>Clear fields</Button><Button variant="secondary" size="sm" disabled={futureWorking} onClick={() => setFutureDriverId(null)}>Close</Button></div>
          </div>
          <div style={{ marginTop: 6, color: '#64748b', fontSize: 11 }}>Clearing both fields and pressing Publish / Update removes the published future position. The server revalidates company membership and active-driver ownership.</div>
        </Panel>
      ) : null}

      <Panel title="Resource filters" description="Search the resource register without changing operational records.">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-2 text-sm font-medium">Search<Input  value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Driver, registration, vehicle, route or future position" /></label>
          <label className="grid gap-2 text-sm font-medium">Availability<NativeSelect className="w-full"  value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="all">All states</option>{availabilityValues.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</NativeSelect></label>
          <label className="grid gap-2 text-sm font-medium">Tracking<NativeSelect className="w-full"  value={tracking} onChange={(event) => setTracking(event.target.value as 'all' | 'live' | 'stale' | 'missing')}><option value="all">All tracking</option><option value="live">Live</option><option value="stale">Stale</option><option value="missing">Missing</option></NativeSelect></label>
          <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 7, minHeight: 32, flexDirection: 'row' }}><input type="checkbox" checked={attentionOnly} onChange={(event) => setAttentionOnly(event.target.checked)} /> Needs attention only</label>
        </div>
      </Panel>

      <Panel title="Fleet resource register" description={`${filtered.length} driver resource(s) in the current view. Vehicle relationships and local alerts are presentation signals, not an eligibility verdict.`}>
        <OriginalDataTable
          rowKey={row => row.id} columns={['Driver / vehicle', 'State', 'Current / last location', 'Future position', 'Future journey / next work', 'Advertising', 'Tracking', 'Attention', 'Action'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:ReactNode[]})=>row.cells[index]}))}
          rows={filtered.map((row) => ({id:row.driver.id,cells:[
            <div key="resource"><strong style={{ display: 'block' }}>{row.driver.display_name ?? row.driver.email ?? 'Driver'}</strong><span style={{ color: '#64748b' }}>{row.vehicleSignal}</span></div>,
            <div key="state"><OriginalStatusBadge tone={row.driver.availability_status === 'available' ? 'success' : row.driver.availability_status === 'busy' ? 'accent' : 'neutral'}>{row.driver.availability_status ?? 'offline'}</OriginalStatusBadge>{row.currentJob ? <span style={{ display: 'block', marginTop: 4, color: '#64748b' }}>Current #{row.currentJob.id.slice(0, 8).toUpperCase()}</span> : null}</div>,
            row.location ? <div key="location"><span style={{ display: 'block' }}>{row.location.lat.toFixed(4)}, {row.location.lng.toFixed(4)}</span><span style={{ color: '#64748b' }}>{when(row.timestamp)}</span></div> : 'No location',
            row.future?.futurePosition ? <div key="future"><span style={{ display: 'block' }}>{row.future.futurePosition}</span><span style={{ color: '#64748b' }}>{when(row.future.futurePositionDate)}{row.future.futurePositionUntil ? ` → ${when(row.future.futurePositionUntil)}` : ''}</span>{row.future.notes ? <span style={{ display: 'block', color: '#64748b' }}>{row.future.notes}</span> : null}</div> : 'Not published',
            <div key="journey"><span style={{ display: 'block' }}>{row.returnJourney ? `${row.returnJourney.fromPostcode ?? 'From TBC'} → ${row.returnJourney.toPostcode ?? 'Go anywhere'}` : 'No return journey'}</span><span style={{ color: '#64748b' }}>{row.nextJob ? `Next ${when(row.nextJob.pickup_datetime)} · ${row.nextJob.pickup_location ?? 'Pickup'}` : row.returnJourney ? when(row.returnJourney.availableFrom) : 'No future allocated job'}</span></div>,
            <OriginalStatusBadge key="advertising" tone={row.vehicle && row.advertising === 'exchange' ? 'success' : row.vehicle && row.advertising === 'partner' ? 'primary' : 'neutral'}>{row.vehicle ? row.advertising : row.vehicles.length > 1 ? 'multiple vehicles' : 'none'}</OriginalStatusBadge>,
            <OriginalStatusBadge key="tracking" tone={row.trackingState === 'live' ? 'success' : row.trackingState === 'stale' ? 'warning' : 'neutral'}>{row.trackingState}</OriginalStatusBadge>,
            row.flags.length ? <div key="flags" style={{ display: 'grid', gap: 3 }}>{row.flags.map((flag) => <OriginalStatusBadge key={flag} tone="warning">{flag}</OriginalStatusBadge>)}</div> : <OriginalStatusBadge key="clear" tone="primary">No local alert</OriginalStatusBadge>,
            <div key="actions" style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}><Button variant="secondary" size="sm" onClick={() => openFuturePosition(row.driver.id, row.future?.futurePosition, row.future?.futurePositionDate, row.future?.futurePositionUntil, row.future?.notes)}>Future Position</Button><Button variant="secondary" size="sm" onClick={() => router.push('/admin/fleet/returns')}>Return Journey</Button><Button variant="secondary" size="sm" onClick={() => router.push('/admin/fleet/positions')}>Track</Button>{row.currentJob ? <Button variant="secondary" size="sm" onClick={() => router.push(`/admin/jobs/${row.currentJob!.id}`)}>Current job</Button> : row.nextJob ? <Button variant="secondary" size="sm" onClick={() => router.push(`/admin/jobs/${row.nextJob!.id}`)}>Next job</Button> : null}</div>,
          ]}))}
          emptyTitle="No fleet resources match the current filters"
        />
      </Panel>

      <Panel title="Company Vehicles" description="Company vehicle register with capacity, assignment, tracking and evidence access in one operational table.">
        <OriginalDataTable
          rowKey={row => row.id} columns={['Vehicle', 'Size / type', 'Year', 'Max payload', 'Assigned driver', 'Tracking', 'Advertising', 'Notify when tracked', 'Documents'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:ReactNode[]})=>row.cells[index]}))}
          rows={data.vehicles.map((vehicle) => {
            const assignedDriver = vehicle.assigned_driver_id ? data.drivers.find((driver) => driver.id === vehicle.assigned_driver_id) ?? null : null;
            const latestLocation = vehicle.assigned_driver_id ? latestLocations.get(vehicle.assigned_driver_id) ?? null : null;
            const locationTime = latestLocation?.recorded_at ?? latestLocation?.updated_at ?? null;
            const locationMs = locationTime ? new Date(locationTime).getTime() : Number.NaN;
            const trackingState = !latestLocation
              ? 'Not tracked'
              : !Number.isFinite(locationMs) || Date.now() - locationMs > 20 * 60_000
                ? 'Stale'
                : 'Live';
            const vehicleDocuments = data.vehicleDocuments.filter((document) => document.vehicle_id === vehicle.id);
            const documentState = vehicleDocuments.length
              ? `${vehicleDocuments.length} recorded`
              : 'No documents';
            const vehicleLabel = [vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.reg_plate || 'Vehicle';
            const capacity = vehicle.payload_kg != null ? `${Math.round(vehicle.payload_kg)} kg` : 'Not recorded';
            const advertisingState = intelligence.advertisingByVehicle.get(vehicle.id) ?? 'none';
            const vehicleWorking = vehicleWorkingId === vehicle.id;
            return {id:vehicle.id,cells:[
              <div key="vehicle"><strong style={{ display: 'block' }}>{vehicleLabel}</strong><span style={{ color: '#64748b' }}>{vehicle.reg_plate ?? 'No registration'}</span></div>,
              <div key="type"><span style={{ display: 'block' }}>{vehicle.type?.replaceAll('_', ' ') ?? 'Not recorded'}</span>{vehicle.has_tail_lift ? <span style={{ color: '#64748b' }}>Tail lift</span> : null}</div>,
              vehicle.manufacture_year ?? '—',
              capacity,
              assignedDriver?.display_name ?? assignedDriver?.email ?? 'Unassigned',
              <div key="tracking"><OriginalStatusBadge tone={trackingState === 'Live' ? 'success' : trackingState === 'Stale' ? 'warning' : 'neutral'}>{trackingState}</OriginalStatusBadge>{locationTime ? <span style={{ display: 'block', marginTop: 3, color: '#64748b' }}>{when(locationTime)}</span> : null}</div>,
              <NativeSelect className="w-full" key="advertising" aria-label={`Advertising state for ${vehicleLabel}`} value={advertisingState} disabled={vehicleWorking} onChange={(event) => void updateVehicleAdvertising(vehicle.id, event.target.value as 'none' | 'exchange' | 'partner')} style={{ ...inputStyle, minWidth: 105 }}><option value="none">None</option><option value="exchange">Exchange</option><option value="partner">Partner</option></NativeSelect>,
              <label key="notify" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, whiteSpace: 'nowrap' }}><input type="checkbox" checked={vehicle.notify_when_tracked === true} disabled={vehicleWorking} onChange={(event) => void updateNotifyWhenTracked(vehicle.id, event.target.checked)} /> Notify</label>,
              <OriginalStatusBadge key="documents" tone={vehicleDocuments.length ? 'primary' : 'warning'}>{documentState}</OriginalStatusBadge>,
            ]};
          })}
          emptyTitle={vehiclesAvailable ? 'No company vehicles recorded' : 'Vehicle data unavailable'} emptyDescription={vehiclesAvailable ? 'Add company vehicles to build the operational fleet register.' : 'The vehicle source could not be confirmed.'}
        />
      </Panel>

      {unassignedVehicles.length > 0 && (
        <Panel title="Unassigned vehicles" description="Vehicles without a linked driver remain visible so they are not lost from operational planning.">
          <OriginalDataTable
            rowKey={row => row.id} columns={['Registration', 'Vehicle', 'Advertising', 'State'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:ReactNode[]})=>row.cells[index]}))}
            rows={unassignedVehicles.map((vehicle) => ({id:vehicle.id,cells:[
              <strong key="reg">{vehicle.reg_plate ?? 'No registration'}</strong>,
              vehicle.type?.replaceAll('_', ' ') ?? 'Vehicle',
              <OriginalStatusBadge key="advertising" tone={intelligence.advertisingByVehicle.get(vehicle.id) === 'exchange' ? 'success' : intelligence.advertisingByVehicle.get(vehicle.id) === 'partner' ? 'primary' : 'neutral'}>{intelligence.advertisingByVehicle.get(vehicle.id) ?? 'none'}</OriginalStatusBadge>,
              <OriginalStatusBadge key="state" tone="warning">Unassigned</OriginalStatusBadge>,
            ]}))}
          />
        </Panel>
      )}
        </main>
      </div>
    </PageContainer></div>
  );
}

const inputStyle = { width: '100%', minHeight: 32, border: '1px solid var(--ws-border, #cfd7e3)', borderRadius: 4, padding: '5px 8px', background: '#fff', color: 'var(--ws-text, #172033)', fontSize: 12, boxSizing: 'border-box' as const };
const labelStyle = { display: 'grid', gap: 4, color: 'var(--ws-muted, #64748b)', fontSize: 11, fontWeight: 700 } as const;

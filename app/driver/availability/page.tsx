'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import Link from 'next/link';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthHeader } from '../../../lib/routeAuthCookie';
import { VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { Button, buttonVariants } from '../../components/workspace/hercules/original/components/ui/button';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';
import { Empty, EmptyHeader, EmptyTitle } from '../../components/workspace/hercules/original/components/ui/empty';

type AvailabilityStatus = 'available' | 'busy' | 'offline';
type SlotName = 'AM' | 'PM' | 'EVENING';
type SlotKey = `${number}_${SlotName}`;

type VehicleRow = {
  id?: string;
  type: string | null;
  reg_plate: string | null;
  payload_kg?: number | null;
  has_tail_lift?: boolean | null;
  assigned_driver_id?: string | null;
};

type DriverRow = {
  id: string;
  display_name: string | null;
  phone: string | null;
  availability_status: string | null;
  status: string | null;
  future_position: string | null;
  future_position_date: string | null;
  future_position_until: string | null;
  future_availability_notes: string | null;
  destination_priority_enabled: boolean;
  destination_radius_miles: number;
  international_work_approved: boolean;
  driver_type: string;
  can_commercial_bid: boolean;
};

type LocationRow = { lat: number | null; lng: number | null; recorded_at: string | null };
type WeeklySlotRow = { day_of_week: number; slot: string; available: boolean };
type WeeklyScheduleResult = { rows: WeeklySlotRow[]; error: string | null; unavailable: boolean };

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOTS: SlotName[] = ['AM', 'PM', 'EVENING'];
const AVAILABILITY_OPTIONS: Array<{ value: AvailabilityStatus; label: string; description: string }> = [
  { value: 'available', label: 'Available', description: 'Marked available for work' },
  { value: 'busy', label: 'On a job', description: 'Executing assigned work' },
  { value: 'offline', label: 'Offline', description: 'Not accepting work' },
];

function fmtDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function humanize(value: string | null | undefined) {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function AvailabilityPage() {
  const { user } = useAuth();
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [driverRow, setDriverRow] = useState<DriverRow | null>(null);
  const [vehicle, setVehicle] = useState<VehicleRow | null>(null);
  const [currentLocation, setCurrentLocation] = useState<LocationRow | null>(null);
  const [availability, setAvailability] = useState<AvailabilityStatus>('offline');
  const [destinationPriority, setDestinationPriority] = useState(true);
  const [destinationRadiusMiles, setDestinationRadiusMiles] = useState('10');
  const [weeklySlots, setWeeklySlots] = useState<Record<SlotKey, boolean>>({} as Record<SlotKey, boolean>);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [scheduleUnavailable, setScheduleUnavailable] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [matchingSaving, setMatchingSaving] = useState(false);
  const [calendarSaving, setCalendarSaving] = useState<SlotKey | null>(null);

  const setTimedSuccess = (message: string) => {
    setSuccessMsg(message);
    window.setTimeout(() => setSuccessMsg(''), 3000);
  };

  const getAuthHeader = useCallback(async () => readRouteAuthHeader(), []);

  const loadCanonicalVehicle = useCallback(async (): Promise<{ vehicle: VehicleRow | null; error: string | null }> => {
    const auth = await getAuthHeader();
    if (!auth) return { vehicle: null, error: 'Canonical active-vehicle session could not be verified.' };
    try {
      const response = await fetch('/api/driver/vehicles', { headers: { Authorization: auth } });
      const payload = (await response.json().catch(() => ({}))) as {
        vehicles?: VehicleRow[];
        canonicalVehicleId?: string | null;
        canonicalVehicleSignalAvailable?: boolean;
        error?: string;
      };
      if (!response.ok) return { vehicle: null, error: payload.error || 'Canonical active-vehicle signal could not be loaded.' };
      if (payload.canonicalVehicleSignalAvailable === false) return { vehicle: null, error: 'Canonical active-vehicle signal is temporarily unavailable.' };
      const vehicles = payload.vehicles ?? [];
      return {
        vehicle: payload.canonicalVehicleId
          ? vehicles.find((item) => item.id === payload.canonicalVehicleId) ?? null
          : null,
        error: null,
      };
    } catch {
      return { vehicle: null, error: 'Canonical active-vehicle signal could not be loaded.' };
    }
  }, [getAuthHeader]);

  const loadWeeklySchedule = useCallback(async (): Promise<WeeklyScheduleResult> => {
    const auth = await getAuthHeader();
    if (!auth) return { rows: [], error: 'Your session has expired. Sign in again to manage your weekly schedule.', unavailable: false };
    try {
      const response = await fetch('/api/driver/availability-slots', { headers: { Authorization: auth } });
      const payload = (await response.json().catch(() => ({}))) as { slots?: WeeklySlotRow[]; error?: string; code?: string };
      if (!response.ok) {
        if (payload.code === 'SCHEDULE_NOT_AVAILABLE') return { rows: [], error: null, unavailable: true };
        return { rows: [], error: payload.error || 'Weekly schedule could not be loaded.', unavailable: false };
      }
      return { rows: payload.slots ?? [], error: null, unavailable: false };
    } catch {
      return { rows: [], error: 'Weekly schedule could not be loaded.', unavailable: false };
    }
  }, [getAuthHeader]);

  const loadAllData = useCallback(async () => {
    if (!driverId || !isSupabaseConfigured) { setLoading(false); return; }
    setLoading(true);
    setError('');

    const [driverRes, vehicleRes, locationRes, slotsRes] = await Promise.all([
      supabase.from('drivers')
        .select('id, display_name, phone, availability_status, status, future_position, future_position_date, future_position_until, future_availability_notes, destination_priority_enabled, destination_radius_miles, international_work_approved, driver_type, can_commercial_bid')
        .eq('id', driverId).maybeSingle(),
      loadCanonicalVehicle(),
      supabase.from('driver_locations').select('lat, lng, recorded_at').eq('driver_id', driverId).order('recorded_at', { ascending: false }).limit(1).maybeSingle(),
      loadWeeklySchedule(),
    ]);

    const issues: string[] = [];
    if (driverRes.error) {
      issues.push('Driver availability profile could not be loaded.');
      setDriverRow(null);
    } else {
      const row = (driverRes.data as DriverRow | null) ?? null;
      setDriverRow(row);
      if (row) {
        setAvailability(row.availability_status === 'available' || row.availability_status === 'busy' || row.availability_status === 'offline' ? row.availability_status : 'offline');
        setDestinationPriority(row.destination_priority_enabled !== false);
        setDestinationRadiusMiles(String(row.destination_radius_miles ?? 10));
      }
    }

    if (vehicleRes.error) issues.push(vehicleRes.error);
    setVehicle(vehicleRes.vehicle);
    if (locationRes.error) issues.push('Current location could not be loaded.');
    setCurrentLocation((locationRes.data as LocationRow | null) ?? null);

    setScheduleUnavailable(slotsRes.unavailable);
    if (slotsRes.error) issues.push(slotsRes.error);
    if (slotsRes.unavailable) setWeeklySlots({} as Record<SlotKey, boolean>);
    else {
      const nextSlots: Record<SlotKey, boolean> = {} as Record<SlotKey, boolean>;
      for (const row of slotsRes.rows) {
        if (row.slot === 'AM' || row.slot === 'PM' || row.slot === 'EVENING') nextSlots[`${row.day_of_week}_${row.slot}` as SlotKey] = row.available;
      }
      setWeeklySlots(nextSlots);
    }

    setError(issues.join(' '));
    setLoading(false);
  }, [driverId, loadCanonicalVehicle, loadWeeklySchedule]);

  useEffect(() => { void loadAllData(); }, [loadAllData]);

  const handleAvailabilityChange = async (next: AvailabilityStatus) => {
    if (!driverId || !isSupabaseConfigured || availabilitySaving) return;
    const previous = availability;
    setAvailability(next);
    setAvailabilitySaving(true);
    setError('');
    const auth = await getAuthHeader();
    if (!auth) {
      setAvailability(previous);
      setError('Your session has expired. Sign in again to update availability.');
      setAvailabilitySaving(false);
      return;
    }
    const response = await fetch('/api/driver/availability-profile', {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ availabilityStatus: next }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; driver?: Partial<DriverRow> };
    if (!response.ok) {
      setAvailability(previous);
      setError(payload.error || 'Availability could not be updated.');
    } else {
      setDriverRow((current) => current ? { ...current, availability_status: payload.driver?.availability_status ?? next } : current);
      setTimedSuccess(`Availability updated to ${AVAILABILITY_OPTIONS.find((option) => option.value === next)?.label ?? next}.`);
    }
    setAvailabilitySaving(false);
  };

  const saveMatchingProfile = async () => {
    if (!driverId || !isSupabaseConfigured || matchingSaving) return;
    const parsedRadius = Number.parseInt(destinationRadiusMiles, 10);
    if (![10, 20, 30, 50, 100, 200, 300].includes(parsedRadius)) { setError('Destination radius must be 10, 20, 30, 50, 100, 200 or 300 miles.'); return; }
    setMatchingSaving(true);
    setError('');
    const auth = await getAuthHeader();
    if (!auth) {
      setError('Your session has expired. Sign in again to update matching preferences.');
      setMatchingSaving(false);
      return;
    }
    const response = await fetch('/api/driver/availability-profile', {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destinationPriorityEnabled: destinationPriority,
        destinationRadiusMiles: parsedRadius,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) setError(payload.error || 'Matching profile could not be saved.');
    else {
      setTimedSuccess('Matching profile updated.');
      setDriverRow((current) => current ? { ...current, destination_priority_enabled: destinationPriority, destination_radius_miles: parsedRadius } : current);
    }
    setMatchingSaving(false);
  };

  const toggleSlot = async (day: number, slot: SlotName) => {
    if (!driverId || !isSupabaseConfigured || scheduleUnavailable) return;
    const key: SlotKey = `${day}_${slot}`;
    // Missing rows are not evidence of availability. The first click explicitly
    // opts that slot in; persisted false rows remain off.
    const current = weeklySlots[key] ?? false;
    const next = !current;
    setCalendarSaving(key);
    setError('');
    setWeeklySlots((previous) => ({ ...previous, [key]: next }));
    const auth = await getAuthHeader();
    if (!auth) {
      setWeeklySlots((previous) => ({ ...previous, [key]: current }));
      setError('Your session has expired. Sign in again to update your weekly schedule.');
      setCalendarSaving(null);
      return;
    }
    try {
      const response = await fetch('/api/driver/availability-slots', {
        method: 'PATCH', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ day_of_week: day, slot, available: next }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!response.ok) {
        setWeeklySlots((previous) => ({ ...previous, [key]: current }));
        if (payload.code === 'SCHEDULE_NOT_AVAILABLE') setScheduleUnavailable(true);
        else setError(payload.error || `The ${DAYS[day]} ${slot} slot could not be updated.`);
      } else setTimedSuccess(`Updated ${DAYS[day]} ${slot}.`);
    } catch {
      setWeeklySlots((previous) => ({ ...previous, [key]: current }));
      setError(`The ${DAYS[day]} ${slot} slot could not be updated.`);
    }
    setCalendarSaving(null);
  };

  const availabilityOption = AVAILABILITY_OPTIONS.find((option) => option.value === availability) ?? AVAILABILITY_OPTIONS[2];
  const availabilityLabel = availabilityOption.label;
  const hasSavedSchedule = Object.keys(weeklySlots).length > 0;
  const vehicleLabel = vehicle ? (VEHICLE_TYPE_LABELS[vehicle.type ?? ''] ?? humanize(vehicle.type)) : 'No canonical active vehicle';
  const hasValidCurrentLocation = typeof currentLocation?.lat === 'number'
    && Number.isFinite(currentLocation.lat)
    && typeof currentLocation?.lng === 'number'
    && Number.isFinite(currentLocation.lng);
  const locationLabel = hasValidCurrentLocation
    ? `${currentLocation!.lat!.toFixed(5)}, ${currentLocation!.lng!.toFixed(5)}`
    : 'Not recorded';

  const factClass = "grid gap-3 text-sm sm:grid-cols-2 [&>div]:min-w-0 [&>div]:space-y-1 [&_dt]:text-muted-foreground [&_dd]:font-medium [&_dd]:break-words";
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-availability>
        <PageContainer>
          <PageHeader eyebrow="Resources" title="Availability"
            description="Keep your live status, matching profile, vehicle identity and weekly availability current."
            meta={<StatusBadge tone={availability === 'available' ? 'success' : availability === 'busy' ? 'warning' : 'neutral'}>{availabilityLabel}</StatusBadge>}
            actions={<Button onClick={() => void loadAllData()} disabled={loading || availabilitySaving || matchingSaving || calendarSaving !== null}>Refresh</Button>}
            toolbar={<nav className="flex flex-wrap gap-2" aria-label="Availability tools">
              <Link className={buttonVariants({variant:'secondary'})} href="/driver/availability/live">Live</Link>
              <Link className={buttonVariants({variant:'default'})} href="/driver/availability" aria-current="page">Future &amp; Schedule</Link>
              <Link className={buttonVariants({variant:'secondary'})} href="/driver/nearby">Who&apos;s Nearby</Link>
            </nav>}
          />
          {successMsg && <Alert role="status">{successMsg}</Alert>}
          {error && <Alert variant="destructive">{error}</Alert>}
          {scheduleUnavailable && <Alert>Weekly schedule storage is unavailable. Live status, destination matching and vehicle identity signals remain available.</Alert>}

          <Panel title="Available Now (manual status)" description={driverRow?.display_name ?? user?.email ?? 'Driver'} bodyClassName="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {AVAILABILITY_OPTIONS.map(option=>(
                <button key={option.value} type="button" className="flex flex-col gap-1 rounded-xl border bg-card p-4 text-left aria-pressed:ring-2 aria-pressed:ring-primary disabled:opacity-60" aria-pressed={availability===option.value} onClick={()=>void handleAvailabilityChange(option.value)} disabled={loading || availabilitySaving}>
                  <strong>{option.label}</strong><span className="text-sm text-muted-foreground">{option.description}</span>
                </button>
              ))}
            </div>
            <dl className={factClass}>
              <div><dt>Canonical vehicle</dt><dd>{vehicleLabel}</dd></div>
              <div><dt>Location</dt><dd>{locationLabel}</dd></div>
              <div><dt>Updated</dt><dd>{fmtDate(currentLocation?.recorded_at ?? null)}</dd></div>
              <div><dt>Message</dt><dd>{availabilityOption.description}</dd></div>
            </dl>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Canonical active vehicle" bodyClassName="space-y-3 p-4">
              <dl className={factClass}>
                <div><dt>Vehicle</dt><dd>{vehicleLabel}</dd></div>
                <div><dt>Registration</dt><dd>{vehicle?.reg_plate ?? 'Not recorded'}</dd></div>
                <div><dt>Payload</dt><dd>{vehicle?.payload_kg != null ? String(vehicle.payload_kg)+' kg' : 'Not recorded'}</dd></div>
                <div><dt>Tail lift</dt><dd>{vehicle ? (vehicle.has_tail_lift == null ? 'Not recorded' : vehicle.has_tail_lift ? 'Yes' : 'No') : 'Not recorded'}</dd></div>
              </dl>
              <p className="text-sm text-muted-foreground">Vehicle identity only; full operational eligibility is revalidated by the server when quoting or allocating work.</p>
            </Panel>
            <Panel title="Future position" bodyClassName="space-y-3 p-4">
              <dl className={factClass}><div><dt>Position</dt><dd>{driverRow?.future_position ?? 'Not advertised'}</dd></div><div><dt>From</dt><dd>{fmtDate(driverRow?.future_position_date ?? null)}</dd></div><div><dt>Until</dt><dd>{fmtDate(driverRow?.future_position_until ?? null)}</dd></div><div><dt>Notes</dt><dd>{driverRow?.future_availability_notes ?? 'None'}</dd></div></dl>
              <Link className={buttonVariants({variant:'secondary'})} href="/driver/returns">Manage return journey</Link>
            </Panel>
          </div>

          <Panel title="Working radius & matching" description="Control how far XDrive should surface suitable work." actions={<Button onClick={()=>void saveMatchingProfile()} disabled={loading || matchingSaving}>{matchingSaving?'Saving...':'Save'}</Button>} bodyClassName="space-y-4 p-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={destinationPriority} onChange={event=>setDestinationPriority(event.target.checked)} /><span>Destination priority</span></label>
              <label className="flex items-center gap-2 text-sm"><span>Radius</span><select className="rounded-md border bg-background p-2" value={destinationRadiusMiles} onChange={event=>setDestinationRadiusMiles(event.target.value)} disabled={!destinationPriority}><option value="10">10</option><option value="20">20</option><option value="30">30</option><option value="50">50</option><option value="100">100</option><option value="150">150</option><option value="200">200</option><option value="300">300</option></select><span>miles</span></label>
            </div>
            <dl className={factClass}>
              <div><dt>Driver type</dt><dd>{humanize(driverRow?.driver_type)}</dd></div>
              <div><dt>Commercial bid flag</dt><dd><StatusBadge tone={driverRow?.can_commercial_bid?'success':'warning'}>{driverRow?.can_commercial_bid?'Enabled':'Restricted'}</StatusBadge></dd></div>
              <div><dt>International work</dt><dd><StatusBadge tone={driverRow?.international_work_approved?'success':'neutral'}>{driverRow?.international_work_approved?'Approved':'UK only'}</StatusBadge></dd></div>
              <div><dt>Driver record</dt><dd><StatusBadge tone={String(driverRow?.status??'').toLowerCase()==='active'?'success':'neutral'}>{humanize(driverRow?.status)}</StatusBadge></dd></div>
            </dl>
          </Panel>

          <Panel title="Scheduled availability (separate from Available Now)" description="Only explicitly saved AM, PM and evening slots are treated as available for marketplace matching." actions={!scheduleUnavailable && <StatusBadge tone={hasSavedSchedule?'primary':'neutral'}>{hasSavedSchedule?'Saved pattern':'No saved pattern'}</StatusBadge>}>
            {scheduleUnavailable || loading ? <Empty role="status"><EmptyHeader><EmptyTitle>{scheduleUnavailable?'Schedule editing is unavailable in this database build.':'Loading weekly schedule...'}</EmptyTitle></EmptyHeader></Empty> : (
              <Table aria-label="Weekly availability">
                <TableHeader><TableRow><TableHead scope="col">Day</TableHead>{SLOTS.map(slot=><TableHead key={slot} scope="col">{slot}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{DAYS.map((day,dayIndex)=><TableRow key={day}><TableHead scope="row">{day}</TableHead>{SLOTS.map(slot=>{
                    const key: SlotKey = (String(dayIndex)+'_'+slot) as SlotKey; const isAvailable = weeklySlots[key] === true; const isSaving = calendarSaving === key;
                    return <TableCell key={slot}><Button type="button" variant={isAvailable?'positive':'secondary'} aria-pressed={isAvailable} aria-label={day+' '+slot+': '+(isAvailable?'Available':'Off')} data-available={isAvailable?'true':'false'} disabled={calendarSaving!==null} onClick={()=>void toggleSlot(dayIndex,slot)}>{isSaving?'Saving...':isAvailable?'Available':'Off'}</Button></TableCell>;
                  })}</TableRow>)}</TableBody>
              </Table>
            )}
          </Panel>
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

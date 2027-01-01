'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, isSupabaseConfigured } from '../../../../lib/supabaseClient';
import { useAuth } from '../../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../../lib/workspaceRole';
import {returnAvailability,returnDateMatches,sortCompanyReturns,validateReturnEditor,type ReturnDateFilter,type ReturnSort} from '../../../components/workspace/companyAdminReturnJourneys';
import { selectWithMissingColumnFallback } from '../../../../lib/supabaseSchemaCompat';
import { useCompanyWorkspaceData, type WorkspaceLocation } from '../../../components/workspace/useCompanyWorkspaceData';
import FleetPositionMap, { type FleetMapPoint } from '../FleetPositionMap';
import {AlertBanner} from '../../../components/workspace/WorkspaceUI';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import {Button,buttonVariants} from '../../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../../components/workspace/hercules/original/components/ui/native-select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '../../../components/workspace/hercules/original/components/ui/dialog';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

type ReturnJourney = {
  id: string;
  company_id: string;
  driver_id: string | null;
  vehicle_type: string | null;
  from_postcode: string | null;
  to_postcode: string | null;
  available_from: string | null;
  available_to: string | null;
  notes: string | null;
  status: string | null;
  created_at: string | null;
};

type ReturnJourneyMeta = {
  notes: string;
  journeyKind: 'ad_hoc' | 'regular';
  viaLocations: string[];
  bodyType: string;
  weightKg: number | null;
  spaceUnits: number | null;
};

type ReturnTab = 'active' | 'all' | 'closed';

const RETURN_COLUMNS = [
  'id',
  'company_id',
  'driver_id',
  'vehicle_type',
  'from_postcode',
  'to_postcode',
  'available_from',
  'available_to',
  'notes',
  'status',
  'created_at',
];

const ACTIVE_STATUSES = new Set(['active', 'available']);
const CLOSED_STATUSES = new Set(['cancelled', 'closed', 'expired', 'completed']);
const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
const finiteNumber = (value: unknown) => {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const decodeJourneyMeta = (value: string | null | undefined): ReturnJourneyMeta => {
  const fallback: ReturnJourneyMeta = { notes: value ?? '', journeyKind: 'ad_hoc', viaLocations: [], bodyType: '', weightKg: null, spaceUnits: null };
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed.source !== 'xdrive_return_exchange_v2') return fallback;
    return {
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      journeyKind: parsed.journeyKind === 'regular' ? 'regular' : 'ad_hoc',
      viaLocations: Array.isArray(parsed.viaLocations) ? parsed.viaLocations.map((item) => String(item ?? '').trim()).filter(Boolean).slice(0, 8) : [],
      bodyType: typeof parsed.bodyType === 'string' ? parsed.bodyType : '',
      weightKg: finiteNumber(parsed.weightKg),
      spaceUnits: finiteNumber(parsed.spaceUnits),
    };
  } catch {
    return fallback;
  }
};
const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not supplied';

const toLocalDateTime = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const returnRouteUrl = (journey: ReturnJourney) => {
  if (!journey.from_postcode) return null;
  const params = new URLSearchParams({ api: '1', origin: journey.from_postcode });
  if (journey.to_postcode) params.set('destination', journey.to_postcode);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

const positionAge = (value: string | null | undefined) => {
  if (!value) return { label: 'No position', stale: true };
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return { label: 'Invalid position time', stale: true };
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 60) return { label: `${minutes}m ago`, stale: minutes > 20 };
  return { label: `${Math.floor(minutes / 60)}h ago`, stale: true };
};

export default function CompanyReturnJourneysPage() {
  const router = useRouter();
  const { user } = useAuth();
  const workspace = useCompanyWorkspaceData();
  const companyAdmin=(user?.workspaceRole??resolveWorkspaceRole(user))==='company_admin';
  const [dateFilter,setDateFilter]=useState<ReturnDateFilter>('all');
  const [returnSort,setReturnSort]=useState<ReturnSort>('soonest');
  const [closeTarget,setCloseTarget]=useState<ReturnJourney|null>(null);
  const [editingExisting,setEditingExisting]=useState(false);
  const [editorError,setEditorError]=useState('');
  const [closeError,setCloseError]=useState('');
  const [journeys, setJourneys] = useState<ReturnJourney[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<ReturnTab>('all');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [driverSearch, setDriverSearch] = useState('');
  const [journeyKindFilter, setJourneyKindFilter] = useState<'all' | 'ad_hoc' | 'regular'>('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [bodyFilter, setBodyFilter] = useState('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editDriverId, setEditDriverId] = useState('');
  const [editFrom, setEditFrom] = useState('');
  const [editTo, setEditTo] = useState('');
  const [editAvailableFrom, setEditAvailableFrom] = useState('');
  const [editAvailableTo, setEditAvailableTo] = useState('');
  const [editVehicleType, setEditVehicleType] = useState('');
  const [editVia, setEditVia] = useState('');
  const [editBodyType, setEditBodyType] = useState('');
  const [editWeightKg, setEditWeightKg] = useState('');
  const [editSpaceUnits, setEditSpaceUnits] = useState('');
  const [editJourneyKind, setEditJourneyKind] = useState<'ad_hoc' | 'regular'>('ad_hoc');
  const [editGoAnywhere, setEditGoAnywhere] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const canManageReturnJourneys = ['owner', 'admin', 'fleet_manager', 'dispatcher'].includes(String(user?.membershipRole ?? '').toLowerCase());

  const loadJourneys = useCallback(async () => {
    if (!isSupabaseConfigured || !workspace.companyId) {
      setJourneys([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');

    const result = await selectWithMissingColumnFallback<ReturnJourney>({
      table: 'return_journeys',
      columns: RETURN_COLUMNS,
      execute: async (columns) => {
        const response = await supabase
          .from('return_journeys')
          .select(columns.join(', '))
          .eq('company_id', workspace.companyId)
          .order('available_from', { ascending: true, nullsFirst: false })
          .limit(250);
        return {
          data: (response.data ?? []) as unknown as ReturnJourney[],
          error: response.error,
        };
      },
    });

    if (result.error) {
      setJourneys([]);
      setError('Return journeys could not be loaded. Refresh the workspace and retry.');
    } else {
      const rows = result.rows.map((row) => ({ ...row, notes: row.notes ?? null }));
      setJourneys(rows);
      if (result.missingColumns.has('notes')) {
        setNotice('Return Journey notes are not available in this database build. Core route, timing, driver and position data remain available.');
      }
    }
    setLoading(false);
  }, [workspace.companyId]);

  useEffect(() => { void loadJourneys(); }, [loadJourneys]);

  const driverById = useMemo(
    () => new Map(workspace.drivers.map((driver) => [driver.id, driver])),
    [workspace.drivers],
  );

  const latestLocationByDriver = useMemo(() => {
    const map = new Map<string, WorkspaceLocation>();
    for (const location of workspace.locations) {
      const current = map.get(location.driver_id);
      const currentAt = current?.recorded_at ?? current?.updated_at ?? '';
      const nextAt = location.recorded_at ?? location.updated_at ?? '';
      if (!current || nextAt > currentAt) map.set(location.driver_id, location);
    }
    return map;
  }, [workspace.locations]);

  const activeDrivers = useMemo(
    () => workspace.drivers.filter((driver) => normalise(driver.status) === 'active'),
    [workspace.drivers],
  );

  const resetEditor = () => {
    setEditingExisting(false);setEditorError('');
    setEditDriverId('');
    setEditFrom('');
    setEditTo('');
    setEditAvailableFrom('');
    setEditAvailableTo('');
    setEditVehicleType('');
    setEditVia('');
    setEditBodyType('');
    setEditWeightKg('');
    setEditSpaceUnits('');
    setEditJourneyKind('ad_hoc');
    setEditGoAnywhere(false);
    setEditNotes('');
  };

  const openNewJourney = () => {
    resetEditor();
    setError('');
    setNotice('');
    setEditorOpen(true);
  };

  const openJourney = (journey: ReturnJourney) => {
    setEditingExisting(true);setEditorError('');
    const meta = decodeJourneyMeta(journey.notes);
    setEditDriverId(journey.driver_id ?? '');
    setEditFrom(journey.from_postcode ?? '');
    setEditTo(journey.to_postcode ?? '');
    setEditAvailableFrom(toLocalDateTime(journey.available_from));
    setEditAvailableTo(toLocalDateTime(journey.available_to));
    setEditVehicleType(journey.vehicle_type ?? '');
    setEditVia(meta.viaLocations.join(', '));
    setEditBodyType(meta.bodyType);
    setEditWeightKg(meta.weightKg == null ? '' : String(meta.weightKg));
    setEditSpaceUnits(meta.spaceUnits == null ? '' : String(meta.spaceUnits));
    setEditJourneyKind(meta.journeyKind);
    setEditGoAnywhere(!journey.to_postcode);
    setEditNotes(meta.notes);
    setError('');
    setNotice('');
    setEditorOpen(true);
  };

  const saveJourney = async (clear = false, journey?: ReturnJourney) => {
    if(saving)return;
    if(companyAdmin){
      if(!canManageReturnJourneys)return;
      setEditorError('');setCloseError('');
      if(!clear){const validation=validateReturnEditor({driverId:editDriverId,activeDriverIds:activeDrivers.map(d=>d.id),from:editFrom,to:editTo,anywhere:editGoAnywhere,start:editAvailableFrom,end:editAvailableTo,weight:editWeightKg,space:editSpaceUnits,via:editVia,notes:editNotes,vehicle:editVehicleType,body:editBodyType});if(validation){setEditorError(validation);return;}}
    }
    const driverId = journey?.driver_id ?? editDriverId;
    if (!workspace.companyId || !driverId) {
      setError('Choose an active driver before publishing return capacity.');
      return;
    }
    if (!clear && !editFrom.trim()) {
      setError('Returning from is required.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Your session has expired. Sign in again.');

      const response = await fetch('/api/admin/return-journeys', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: workspace.companyId,
          driverId,
          fromPostcode: clear ? null : editFrom.trim(),
          toPostcode: clear ? null : editTo.trim() || null,
          availableFrom: clear || !editAvailableFrom ? null : new Date(editAvailableFrom).toISOString(),
          availableTo: clear || !editAvailableTo ? null : new Date(editAvailableTo).toISOString(),
          vehicleType: clear ? null : editVehicleType.trim() || null,
          notes: clear ? null : editNotes.trim() || null,
          journeyKind: clear ? 'ad_hoc' : editJourneyKind,
          viaLocations: clear ? [] : editVia.split(',').map((value) => value.trim()).filter(Boolean),
          bodyType: clear ? null : editBodyType.trim() || null,
          weightKg: clear || !editWeightKg.trim() ? null : Number(editWeightKg),
          spaceUnits: clear || !editSpaceUnits.trim() ? null : Number(editSpaceUnits),
          goAnywhere: clear ? false : editGoAnywhere,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Return journey could not be updated.');

      setEditorOpen(false);
      setCloseTarget(null);
      resetEditor();
      await loadJourneys();
      setNotice(clear ? 'Return journey closed.' : 'Return journey published.');
    } catch (reason) {
      const message=reason instanceof Error ? reason.message : 'Return journey could not be updated.';
      setError(message);if(companyAdmin){if(clear)setCloseError(message);else setEditorError(message);}
    } finally {
      setSaving(false);
    }
  };

  const vehicleOptions = useMemo(() => [...new Set(journeys.map((journey) => journey.vehicle_type).filter((value): value is string => Boolean(value)))].sort(), [journeys]);
  const bodyOptions = useMemo(() => [...new Set(journeys.map((journey) => decodeJourneyMeta(journey.notes).bodyType).filter(Boolean))].sort(), [journeys]);

  const visible = useMemo(() => {
    const fromTerm = from.trim().toLowerCase();
    const toTerm = to.trim().toLowerCase();
    const driverTerm = driverSearch.trim().toLowerCase();
    const records=journeys
      .filter((journey) => {
        const status = companyAdmin?returnAvailability(journey):normalise(journey.status);
        if (tab === 'active') return ACTIVE_STATUSES.has(status);
        if (tab === 'closed') return CLOSED_STATUSES.has(status);
        return true;
      })
      .filter((journey) => !fromTerm || String(journey.from_postcode ?? '').toLowerCase().includes(fromTerm))
      .filter((journey) => !toTerm || String(journey.to_postcode ?? '').toLowerCase().includes(toTerm))
      .filter((journey) => journeyKindFilter === 'all' || decodeJourneyMeta(journey.notes).journeyKind === journeyKindFilter)
      .filter((journey) => vehicleFilter === 'all' || normalise(journey.vehicle_type) === normalise(vehicleFilter))
      .filter((journey) => bodyFilter === 'all' || normalise(decodeJourneyMeta(journey.notes).bodyType) === normalise(bodyFilter))
      .filter((journey) => {
        if (!driverTerm) return true;
        const driver = journey.driver_id ? driverById.get(journey.driver_id) : undefined;
        return `${driver?.display_name ?? ''} ${driver?.email ?? ''}`.toLowerCase().includes(driverTerm);
      });
    return companyAdmin?sortCompanyReturns(records.filter(row=>returnDateMatches(row,dateFilter)),returnSort):records;
  }, [bodyFilter, driverById, driverSearch, from, journeyKindFilter, journeys, tab, to, vehicleFilter,companyAdmin,dateFilter,returnSort]);

  const mapPoints = useMemo<FleetMapPoint[]>(() => {
    const points: FleetMapPoint[] = [];
    const seen = new Set<string>();
    for (const journey of visible) {
      if (!journey.driver_id || seen.has(journey.driver_id)) continue;
      const location = latestLocationByDriver.get(journey.driver_id);
      if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) continue;
      const driver = driverById.get(journey.driver_id);
      const timestamp = location.recorded_at ?? location.updated_at ?? null;
      const age = positionAge(timestamp);
      points.push({
        driverId: journey.driver_id,
        driverName: driver?.display_name ?? driver?.email ?? 'Driver',
        lat: location.lat,
        lng: location.lng,
        timestamp,
        stale: age.stale,
      });
      seen.add(journey.driver_id);
    }
    return points;
  }, [driverById, latestLocationByDriver, visible]);

  return (
    <div className="hercules-original-surface" data-hercules-return-journeys><PageContainer>
      <PageHeader
        eyebrow="Carrier capacity"
        title="Return Journeys"
        description="Company return capacity published by drivers in this carrier organisation, with availability window, driver contact and last-position context."
      />

      {workspace.error && <AlertBanner tone="warning">Some fleet context is unavailable. Return Journey records remain separated from unavailable workspace datasets.</AlertBanner>}
      {notice && <AlertBanner tone="info">{notice}</AlertBanner>}
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      {editorOpen && canManageReturnJourneys ? (
        <Panel title={companyAdmin&&editingExisting?"Update Return Journey":"Publish Return Journey"} actions={<Button variant="secondary" onClick={()=>{setEditorOpen(false);resetEditor()}}>Close</Button>} bodyClassName="space-y-3 p-4">
          {companyAdmin&&editorError&&<AlertBanner tone="danger">{editorError}</AlertBanner>}
          {companyAdmin&&<p style={{margin:'8px 0',fontSize:12}}>Publishing replaces the selected driver's current return capacity. Historical records cannot be edited here.</p>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="grid gap-2 text-sm font-medium">DRIVER<NativeSelect className="w-full" disabled={companyAdmin&&editingExisting} value={editDriverId} onChange={(event) => {
              const driverId = event.target.value;
              setEditDriverId(driverId);
              const vehicle = workspace.vehicles.find((item) => item.assigned_driver_id === driverId);
              if (vehicle?.type) setEditVehicleType(vehicle.type);
            }}><option value="">Choose active driver</option>{activeDrivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.display_name ?? driver.email ?? 'Driver'}</option>)}</NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">FROM<Input value={editFrom} onChange={(event) => setEditFrom(event.target.value)} placeholder="Postcode / area" /></label>
            <label className="grid gap-2 text-sm font-medium">TO<Input value={editTo} disabled={editGoAnywhere} onChange={(event) => setEditTo(event.target.value)} placeholder="Postcode / anywhere" /></label>
            <label className="grid gap-2 text-sm font-medium">VEHICLE<Input value={editVehicleType} onChange={(event) => setEditVehicleType(event.target.value)} placeholder="Vehicle type" /></label>
            <label className="grid gap-2 text-sm font-medium">AVAILABLE FROM<Input type="datetime-local" value={editAvailableFrom} onChange={(event) => setEditAvailableFrom(event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-medium">AVAILABLE TO<Input type="datetime-local" value={editAvailableTo} onChange={(event) => setEditAvailableTo(event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-medium">JOURNEY TYPE<NativeSelect className="w-full" value={editJourneyKind} onChange={(event) => setEditJourneyKind(event.target.value as 'ad_hoc' | 'regular')}><option value="ad_hoc">Ad hoc</option><option value="regular">Regular</option></NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">BODY TYPE<Input value={editBodyType} onChange={(event) => setEditBodyType(event.target.value)} placeholder="e.g. box / curtain side" /></label>
            <label className="grid gap-2 text-sm font-medium">WEIGHT KG<Input type="number" min="0" value={editWeightKg} onChange={(event) => setEditWeightKg(event.target.value)} placeholder="Available payload" /></label>
            <label className="grid gap-2 text-sm font-medium">SPACE / PALLETS<Input type="number" min="0" value={editSpaceUnits} onChange={(event) => setEditSpaceUnits(event.target.value)} placeholder="Available units" /></label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">VIA LOCATIONS<Input value={editVia} onChange={(event) => setEditVia(event.target.value)} placeholder="Comma-separated via locations" /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={editGoAnywhere} onChange={(event) => { setEditGoAnywhere(event.target.checked); if (event.target.checked) setEditTo(''); }} />GO ANYWHERE</label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">NOTES<Input value={editNotes} onChange={(event) => setEditNotes(event.target.value)} placeholder="Return capacity notes" /></label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, paddingTop: 8 }}>
            <Button variant="positive" disabled={saving || !editDriverId || !editFrom.trim()} onClick={() => void saveJourney(false)}>{saving ? 'Publishing…' : 'Publish / Update'}</Button>
          </div>
        </Panel>
      ) : null}

      {companyAdmin&&closeTarget&&<Dialog open={Boolean(closeTarget)} onOpenChange={open=>{if(!open&&!saving){setCloseTarget(null);setCloseError('')}}}><DialogContent showCloseButton={!saving}><DialogHeader><DialogTitle>Close return capacity?</DialogTitle><DialogDescription>This removes current published return capacity for the selected driver. Confirm only the return you intend to close.</DialogDescription></DialogHeader><p><strong>{closeTarget.from_postcode||'Not supplied'} → {closeTarget.to_postcode||'Go Anywhere'}</strong></p>{closeError&&<AlertBanner tone="danger">{closeError}</AlertBanner>}<DialogFooter><Button variant="secondary" disabled={saving} onClick={()=>setCloseTarget(null)}>Cancel</Button><Button variant="danger" disabled={saving} onClick={()=>void saveJourney(true,closeTarget)}>Confirm close return</Button></DialogFooter></DialogContent></Dialog>}<div className="min-w-0 space-y-4">
        <Panel title="Filter Returns" bodyClassName="p-4">

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-2 text-sm font-medium">FROM<Input value={from} onChange={(event) => setFrom(event.target.value)} placeholder="Postcode" /></label>
            <label className="grid gap-2 text-sm font-medium">TO<Input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Postcode" /></label>
            <label className="grid gap-2 text-sm font-medium">DRIVER<Input value={driverSearch} onChange={(event) => setDriverSearch(event.target.value)} placeholder="Name / email" /></label>
            <label className="grid gap-2 text-sm font-medium">STATUS<NativeSelect className="w-full" value={tab} onChange={(event) => setTab(event.target.value as ReturnTab)}><option value="all">All states</option><option value="active">Active</option><option value="closed">Closed</option></NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">VEHICLE<NativeSelect className="w-full" value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}><option value="all">All vehicle types</option>{vehicleOptions.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}</NativeSelect></label>
            <label className="grid gap-2 text-sm font-medium">BODY TYPE<NativeSelect className="w-full" value={bodyFilter} onChange={(event) => setBodyFilter(event.target.value)}><option value="all">All body types</option>{bodyOptions.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}</NativeSelect></label>
            {companyAdmin&&<><label className="grid gap-2 text-sm font-medium">AVAILABILITY DATE<NativeSelect className="w-full" value={dateFilter} onChange={event=>setDateFilter(event.target.value as ReturnDateFilter)}><option value="all">Any date</option><option value="today">Today</option><option value="next7">Next 7 days</option></NativeSelect></label><label className="grid gap-2 text-sm font-medium">SORT BY<NativeSelect className="w-full" value={returnSort} onChange={event=>setReturnSort(event.target.value as ReturnSort)}><option value="soonest">Availability (soonest)</option><option value="latest">Availability (latest)</option><option value="route">Route (A–Z)</option></NativeSelect></label></>}
            <div style={{ fontSize: 11, color: '#64748b', lineHeight: '15px' }}>Filters apply live to company return records.</div>
            <Button variant="secondary" onClick={() => void loadJourneys()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button>
            <Button variant="secondary" onClick={() => { setFrom(''); setTo(''); setDriverSearch(''); setTab('all'); setJourneyKindFilter('all'); setVehicleFilter('all'); setBodyFilter('all');setDateFilter('all');setReturnSort('soonest'); }}>Clear filters</Button>
          </div>
        </Panel>

        <main style={{ minWidth: 0 }}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            {companyAdmin&&<span role="status">{loading?'Loading return records…':error?'Return results unavailable':visible.length+' return records in this view'}</span>}
            <span className="flex flex-wrap gap-2">
              {canManageReturnJourneys ? <Button variant="positive" onClick={openNewJourney}>Add Journey</Button> : null}
              <Button variant="secondary" onClick={() => { setTab('all'); setJourneyKindFilter('all'); }}>Our Journeys</Button>
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <div className="flex flex-wrap rounded-lg bg-muted p-1" role="tablist" aria-label="Return journey types" style={{ display: 'flex', overflowX: 'auto', marginBottom: 0 }}>
              {([
                ['all', 'All'],
                ['ad_hoc', 'Ad Hoc'],
                ['regular', 'Regular'],
              ] as const).map(([id, label]) => (
                <Button variant={journeyKindFilter===id?"default":"secondary"} key={id} type="button" role="tab" aria-selected={journeyKindFilter === id} data-active={journeyKindFilter === id ? 'true' : 'false'} onClick={() => setJourneyKindFilter(id)}>{label}</Button>
              ))}
            </div>
            <div role="group" aria-label="Return journey view mode" style={{ display: 'inline-flex', minHeight: 30, border: '1px solid var(--ws-border)', borderRadius: 4, overflow: 'hidden', background: '#fff' }}>
              <Button variant={viewMode==="list"?"default":"secondary"} type="button" onClick={()=>setViewMode("list")} aria-pressed={viewMode==="list"}>List View</Button>
              <Button variant={viewMode==="map"?"default":"secondary"} type="button" onClick={()=>setViewMode("map")} aria-pressed={viewMode==="map"}>Map View</Button>
            </div>
          </div>

          {viewMode === 'map' && !loading ? (
            <section className="rounded-xl border bg-card p-4 space-y-3" aria-label="Return journey live positions">
              <div className="flex flex-wrap items-center gap-2 text-sm" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong>Return-capacity driver positions</strong>
                <span>{mapPoints.length} tracked driver{mapPoints.length === 1 ? '' : 's'} in this filtered return view</span>
              </div>
              <FleetPositionMap points={mapPoints} selectedDriverId={null} mode="live" />
              <div style={{ marginTop: 6, color: '#64748b', fontSize: 11, lineHeight: '15px' }}>Map markers show the latest authorised driver positions only. They do not fabricate a route or ETA for return capacity.</div>
            </section>
          ) : null}

          {loading ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">Loading return journeys...</p>
          ) : visible.length === 0 ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">No return journeys in this view. Adjust the filters or selected state.</p>
          ) : viewMode === 'list' ? (
            <div className="space-y-3">
              {visible.map((journey) => {
                const meta = decodeJourneyMeta(journey.notes);
                const driver = journey.driver_id ? driverById.get(journey.driver_id) : undefined;
                const location = journey.driver_id ? latestLocationByDriver.get(journey.driver_id) : undefined;
                const locationTimestamp = location?.recorded_at ?? location?.updated_at ?? null;
                const locationState = positionAge(locationTimestamp);
                const status = companyAdmin?returnAvailability(journey):normalise(journey.status);
                const statusTone = ACTIVE_STATUSES.has(status) ? 'success' as const : CLOSED_STATUSES.has(status) ? 'neutral' as const : 'primary' as const;

                return (
                  <article key={journey.id} className="rounded-xl border bg-card p-4 space-y-3" data-state={status}>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="min-w-0 flex flex-col gap-1 text-sm">
                        <span className="text-xs text-muted-foreground">From</span>
                        <strong>{journey.from_postcode || 'Not supplied'}</strong>
                        <span>Available {when(journey.available_from)}</span>
                      </div>
                      <div className="min-w-0 flex flex-col gap-1 text-sm">
                        <span className="text-xs text-muted-foreground">To</span>
                        <strong>{journey.to_postcode || 'Go Anywhere'}</strong>
                        <span>{meta.viaLocations.length ? `Via ${meta.viaLocations.join(' · ')}` : journey.available_to ? `Until ${when(journey.available_to)}` : 'Open-ended availability window'}</span>
                      </div>
                      <div className="min-w-0 flex flex-col gap-1 text-sm">
                        <span className="text-xs text-muted-foreground">Vehicle / driver</span>
                        <strong>{(journey.vehicle_type || 'Not supplied').replace(/_/g, ' ')}</strong>
                        <span>{meta.bodyType ? `${meta.bodyType.replace(/_/g, ' ')} · ` : ''}{meta.weightKg != null ? `${meta.weightKg} kg · ` : ''}{meta.spaceUnits != null ? `${meta.spaceUnits} units · ` : ''}{driver?.display_name ?? driver?.email ?? 'Driver not supplied'}{driver?.phone ? ` · ${driver.phone}` : ''}</span>
                      </div>
                      <div className="min-w-0 flex flex-col gap-1 text-sm">
                        <span className="text-xs text-muted-foreground">Status / position</span>
                        <StatusBadge tone={statusTone}>{companyAdmin?status:journey.status??"unknown"}</StatusBadge>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          <StatusBadge tone={location?(locationState.stale?"warning":"success"):"neutral"}>{location?(locationState.stale?"Position stale":"Position fresh"):"No position"}</StatusBadge>
                          <span>{locationState.label}</span>
                        </span>
                      </div>
                    </div>

                    {meta.notes.trim() ? (
                      <div style={{ padding: '7px 10px', borderTop: '1px solid var(--ws-border-soft)', background: '#f8fafc', color: 'var(--ws-text)', fontSize: 12, lineHeight: '16px' }}>
                        <strong style={{ color: 'var(--ws-navy)' }}>Return notes:</strong> {meta.notes.trim()}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span>Return #{journey.id.slice(0, 8).toUpperCase()}</span>
                      <span>Created {when(journey.created_at)}</span>
                      <span>{meta.journeyKind === 'regular' ? 'Regular journey' : 'Ad hoc journey'}</span>
                      <span>Company-owned return capacity</span>
                      <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                        {location ? <Button variant="secondary" onClick={() => router.push('/admin/fleet/positions')}>Locate</Button> : null}
                        {returnRouteUrl(journey) ? <a href={returnRouteUrl(journey) ?? undefined} target="_blank" rel="noreferrer" className={buttonVariants({variant:"secondary",size:"sm"})}>Open Route</a> : null}
                        {driver?.phone ? <a href={`tel:${driver.phone.replace(/\s+/g, '')}`} className={buttonVariants({variant:"secondary",size:"sm"})}>Call driver</a> : null}
                        {canManageReturnJourneys && journey.driver_id && (!companyAdmin || ACTIVE_STATUSES.has(status)) ? <Button variant="secondary" onClick={() => openJourney(journey)}>Edit</Button> : null}
                        {canManageReturnJourneys && journey.driver_id && ACTIVE_STATUSES.has(status) ? <Button variant="danger" disabled={saving} onClick={() => {if(companyAdmin){setCloseError('');setCloseTarget(journey)}else void saveJourney(true,journey)}}>Close Return</Button> : null}
                        {journey.driver_id ? <Button variant="secondary" onClick={() => router.push('/admin/fleet/drivers')}>Manage driver</Button> : <span>Driver action unavailable</span>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}
        </main>
      </div>
    </PageContainer></div>
  );
}

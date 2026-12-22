'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {useAuth} from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import CompanyAvailability from '../../components/workspace/hercules/company-availability';
import HerculesPanel from '../../components/workspace/hercules/panel';
import TableToolbar from '../../components/workspace/hercules/table-toolbar';
import {unavailable} from '../../components/workspace/AdminDashboardShared';
import { useRouter } from 'next/navigation';
import FleetPositionMap, { type FleetMapPoint } from '../fleet/FleetPositionMap';
import { useCompanyWorkspaceData, type WorkspaceLocation } from '../../components/workspace/useCompanyWorkspaceData';
import { useOperationsIntelligence } from '../../components/workspace/useOperationsIntelligence';
import { usePrivateNetworkGroups } from '../../components/workspace/usePrivateNetworkGroups';
import { supabase } from '../../../lib/supabaseClient';
import { AVAILABILITY_BODY_TYPE_OPTIONS, matchesAvailabilityFilters, type AvailabilityTab } from '../../../lib/availability/canonicalAvailability';
import { marketplaceVehicleSizeOptions, vehicleMatchesMarketplaceSizeRange } from '../../../lib/vehicleSizeRange';
import {
  ActionButton,
  AlertBanner,
  DataTable,
  EmptyState,
  PageFrame,
  Panel,
  OperationalPageLayout,
  OperationalFilters,
  OperationalFilterField,
  OperationalFilterInput,
  OperationalFilterSelect,
} from '../../components/workspace/WorkspaceUI';

type Tab = Exclude<AvailabilityTab, 'future'> | 'all';

const LIVE_AVAILABILITY_DEFAULTS_KEY = 'xdrive:carrier:live-availability:defaults';
const LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS = (() => {
  const options = marketplaceVehicleSizeOptions();
  const lower = Math.max(0, options.findIndex((option) => option.value === 'motorbike'));
  const upper = options.findIndex((option) => option.value === 'truck_7_5t');
  return upper >= lower ? options.slice(lower, upper + 1) : options.slice(lower);
})();
const isUkCoordinate = (lat: number, lng: number) => lat >= 49.8 && lat <= 60.9 && lng >= -8.7 && lng <= 1.9;

type NearbyAvailabilityPosition = {
  driver_id?: string | null;
  company_id: string | null;
  member_name?: string | null;
  member_code?: string | null;
  member_type?: string | null;
  scope: 'fleet' | 'exchange';
  lat: number;
  lng: number;
  vehicle_type?: string | null;
  body_type?: string | null;
  payload_kg?: number | null;
  pallets_capacity?: number | null;
  has_tail_lift?: boolean | null;
  available_until?: string | null;
  recorded_at?: string | null;
  distance_miles?: number | null;
};

type NearbyAvailabilityResponse = {
  positions?: NearbyAvailabilityPosition[];
  search?: { postcode?: string | null; radiusMiles?: number; resolved?: boolean | null };
  error?: string;
};

const IN_PROGRESS = new Set([
  'accepted', 'on_my_way', 'on_my_way_to_pickup', 'on_site_pickup', 'loaded', 'collected',
  'in_transit', 'on_my_way_to_delivery', 'on_site_delivery',
]);

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

const nearbyPointKey = (position: NearbyAvailabilityPosition, index: number) =>
  `exchange:${position.company_id ?? 'unknown'}:${position.vehicle_type ?? 'vehicle'}:${position.recorded_at ?? 'time'}:${index}`;

const isStale = (timestamp: string | null | undefined) => {
  if (!timestamp) return true;
  const parsed = new Date(timestamp).getTime();
  return !Number.isFinite(parsed) || Date.now() - parsed > 20 * 60_000;
};

export default function LiveAvailabilityPage() {
  const data = useCompanyWorkspaceData();
  const {user}=useAuth();
  const companyAdmin=resolveWorkspaceRole(user)==='company_admin';
  const nearbyRequest=useRef(0);
  const [nearbyLoadedCompany,setNearbyLoadedCompany]=useState<string|null>(null);
  const intelligence = useOperationsIntelligence(data.companyId);
  const privateGroups = usePrivateNetworkGroups(data.companyId);
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('all');
  const [region, setRegion] = useState<'uk-euro' | 'euro'>('uk-euro');
  const [vehicleDropdownMode, setVehicleDropdownMode] = useState(false);
  const [vehicleMinIndex, setVehicleMinIndex] = useState(0);
  const [vehicleMaxIndex, setVehicleMaxIndex] = useState(Math.max(0, LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1));
  const [nearbyVehicle, setNearbyVehicle] = useState('all');
  const [nearbyBody, setNearbyBody] = useState('all');
  const [nearbyGroupId, setNearbyGroupId] = useState('');
  const [nearbyPostcode, setNearbyPostcode] = useState('');
  const [nearbyPostcodeArea, setNearbyPostcodeArea] = useState('');
  const [nearbyRadius, setNearbyRadius] = useState('30');
  const [nearbyQuery, setNearbyQuery] = useState({ postcode: '', radius: '30', vehicle: 'all', body: 'all', groupId: '' });
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [nearbyPositions, setNearbyPositions] = useState<NearbyAvailabilityPosition[]>([]);
  const [fleetPresencePositions, setFleetPresencePositions] = useState<NearbyAvailabilityPosition[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  const [nearbyError, setNearbyError] = useState('');
  const [filterNotice, setFilterNotice] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(false);

  const loadNearby = useCallback(async () => {
    const request=++nearbyRequest.current;
    const scope=data.companyId;
    setNearbyLoadedCompany(null);
    setNearbyLoading(true);
    setNearbyError('');
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if(request!==nearbyRequest.current)return;
    if (!token) {
      setNearbyPositions([]);
      setFleetPresencePositions([]);
      setNearbyError('Live availability could not be verified because the session is unavailable.');
      setNearbyLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams();
      if (nearbyQuery.postcode.trim()) params.set('postcode', nearbyQuery.postcode.trim());
      params.set('radiusMiles', nearbyQuery.radius);
      params.set('scope', 'exchange');
      if (nearbyQuery.vehicle !== 'all') params.set('vehicleType', nearbyQuery.vehicle);
      if (nearbyQuery.body !== 'all') params.set('bodyType', nearbyQuery.body);
      if (nearbyQuery.groupId) params.set('groupId', nearbyQuery.groupId);
      const [exchangeResponse, fleetResponse] = await Promise.all([
        fetch(`/api/availability/nearby?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
        fetch('/api/availability/nearby?scope=fleet', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
      ]);
      const [payload, fleetPayload] = await Promise.all([
        exchangeResponse.json().catch(() => ({})) as Promise<NearbyAvailabilityResponse>,
        fleetResponse.json().catch(() => ({})) as Promise<NearbyAvailabilityResponse>,
      ]);
      if(request!==nearbyRequest.current)return;
      setNearbyLoadedCompany(scope);
      setNearbyPositions(exchangeResponse.ok
        ? (payload.positions ?? []).filter((position) => position.scope === 'exchange')
        : []);
      setFleetPresencePositions(fleetResponse.ok
        ? (fleetPayload.positions ?? []).filter((position) => position.scope === 'fleet' && (!data.companyId || position.company_id === data.companyId))
        : []);
      if (!exchangeResponse.ok || !fleetResponse.ok) {
        setNearbyError(payload.error ?? fleetPayload.error ?? 'Part of Live Availability could not be loaded.');
      }
    } catch {
      if(request!==nearbyRequest.current)return;
      setNearbyPositions([]);
      setFleetPresencePositions([]);
      setNearbyError('Live availability could not be loaded. Check the connection and retry.');
    } finally {
      if(request===nearbyRequest.current)setNearbyLoading(false);
    }
  }, [data.companyId, nearbyQuery.body, nearbyQuery.groupId, nearbyQuery.postcode, nearbyQuery.radius, nearbyQuery.vehicle]);

  useEffect(() => {
    void loadNearby();
    return ()=>{nearbyRequest.current++};
  }, [loadNearby]);

  useEffect(() => {
    const raw = nearbyPostcode.trim().toUpperCase();
    if (raw.length < 2) {
      setNearbyPostcodeArea('');
      return;
    }
    const timer = window.setTimeout(async () => {
      const compact = raw.replace(/\s+/g, '');
      const fullPostcode = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact);
      const outcode = /^[A-Z]{1,2}\d[A-Z\d]?$/.test(compact);
      if (!fullPostcode && !outcode) {
        setNearbyPostcodeArea('');
        return;
      }
      try {
        const response = await fetch(`/api/location/postcode-area?q=${encodeURIComponent(compact)}`, { cache: 'no-store' });
        if (!response.ok) {
          setNearbyPostcodeArea('');
          return;
        }
        const payload = await response.json() as { area?: string | null };
        setNearbyPostcodeArea(payload.area ?? '');
      } catch {
        setNearbyPostcodeArea('');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [nearbyPostcode]);

  const refreshAll = async () => {
    await Promise.all([data.refresh(), intelligence.refresh(), loadNearby()]);
  };

  const clearFilters = () => {
    setSearch('');
    setAvailability('all');
    setRegion('uk-euro');
    setVehicleDropdownMode(false);
    setVehicleMinIndex(0);
    setVehicleMaxIndex(Math.max(0, LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1));
    setNearbyVehicle('all');
    setNearbyBody('all');
    setNearbyGroupId('');
    setNearbyPostcode('');
    setNearbyPostcodeArea('');
    setNearbyRadius('30');
    setNearbyQuery({ postcode: '', radius: '30', vehicle: 'all', body: 'all', groupId: '' });
    setFilterNotice('');
  };

  const saveDefaults = () => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LIVE_AVAILABILITY_DEFAULTS_KEY, JSON.stringify({
      tab,
      availability,
      region,
      vehicleDropdownMode,
      vehicleMinIndex,
      vehicleMaxIndex,
      nearbyVehicle,
      nearbyBody,
      nearbyGroupId,
      nearbyPostcode,
      nearbyRadius,
    }));
    setFilterNotice('Availability filter defaults saved on this device.');
  };

  const loadDefaults = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(LIVE_AVAILABILITY_DEFAULTS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{ tab: Tab; availability: string; region: 'uk-euro' | 'euro'; vehicleDropdownMode: boolean; vehicleMinIndex: number; vehicleMaxIndex: number; nearbyVehicle: string; nearbyBody: string; nearbyGroupId: string; nearbyPostcode: string; nearbyRadius: string }>;
      if (parsed.tab === 'all' || parsed.tab === 'live' || parsed.tab === 'nearby') setTab(parsed.tab);
      if (typeof parsed.availability === 'string') setAvailability(parsed.availability);
      if (parsed.region === 'uk-euro' || parsed.region === 'euro') setRegion(parsed.region);
      const savedDropdownMode = parsed.vehicleDropdownMode === true;
      setVehicleDropdownMode(savedDropdownMode);
      if (Number.isInteger(parsed.vehicleMinIndex)) setVehicleMinIndex(Math.max(0, Math.min(LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1, Number(parsed.vehicleMinIndex))));
      if (Number.isInteger(parsed.vehicleMaxIndex)) setVehicleMaxIndex(Math.max(0, Math.min(LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1, Number(parsed.vehicleMaxIndex))));
      const savedVehicle = typeof parsed.nearbyVehicle === 'string' ? parsed.nearbyVehicle : 'all';
      const savedBody = typeof parsed.nearbyBody === 'string' ? parsed.nearbyBody : 'all';
      const savedGroupId = typeof parsed.nearbyGroupId === 'string' ? parsed.nearbyGroupId : '';
      setNearbyVehicle(savedVehicle);
      setNearbyBody(savedBody);
      setNearbyGroupId(savedGroupId);
      const savedPostcode = typeof parsed.nearbyPostcode === 'string' ? parsed.nearbyPostcode : '';
      const savedRadius = typeof parsed.nearbyRadius === 'string' ? parsed.nearbyRadius : '30';
      setNearbyPostcode(savedPostcode);
      setNearbyRadius(savedRadius);
      setNearbyQuery({ postcode: savedPostcode, radius: savedRadius, vehicle: savedDropdownMode ? savedVehicle : 'all', body: savedBody, groupId: savedGroupId });
      setFilterNotice('Saved availability defaults loaded.');
    } catch {
      setFilterNotice('Saved availability defaults could not be read.');
    }
  }, []);

  useEffect(() => {
    loadDefaults();
  }, [loadDefaults]);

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

  const fleetPresenceByDriver = useMemo(() => new Map(
    fleetPresencePositions
      .filter((position) => position.driver_id)
      .map((position) => [String(position.driver_id), position] as const),
  ), [fleetPresencePositions]);

  const driverRows = useMemo(() => data.drivers.map((driver) => {
    const trackedLocation = latestLocations.get(driver.id) ?? null;
    const presence = fleetPresenceByDriver.get(driver.id) ?? null;
    const trackedAt = trackedLocation?.recorded_at ?? trackedLocation?.updated_at ?? null;
    const presenceAt = presence?.recorded_at ?? null;
    const trackedMs = trackedAt ? new Date(trackedAt).getTime() : Number.NEGATIVE_INFINITY;
    const presenceMs = presenceAt ? new Date(presenceAt).getTime() : Number.NEGATIVE_INFINITY;
    const location: WorkspaceLocation | null = presence && presenceMs >= trackedMs
      ? { id: `availability:${driver.id}`, driver_id: driver.id, job_id: null, lat: presence.lat, lng: presence.lng, recorded_at: presence.recorded_at ?? null, updated_at: null }
      : trackedLocation;
    const timestamp = location?.recorded_at ?? location?.updated_at ?? null;
    const timestampMs = timestamp ? new Date(timestamp).getTime() : Number.NaN;
    const stale = Boolean(location) && (!Number.isFinite(timestampMs) || Date.now() - timestampMs > 20 * 60_000);
    const vehicle = data.vehicles.find((item) => item.assigned_driver_id === driver.id) ?? null;
    const jobs = data.jobs.filter((job) => job.assigned_driver_id === driver.id && !['completed', 'cancelled'].includes(String(job.current_status ?? job.status ?? '').toLowerCase()));
    const currentJob = jobs.find((job) => {
      const status = String(job.current_status ?? job.status ?? '').toLowerCase();
      const pickupTime = job.pickup_datetime ? new Date(job.pickup_datetime).getTime() : Number.NaN;
      return IN_PROGRESS.has(status) || (Number.isFinite(pickupTime) && pickupTime <= Date.now() + 30 * 60_000);
    }) ?? null;
    const nextJob = jobs
      .filter((job) => job.id !== currentJob?.id && job.pickup_datetime && new Date(job.pickup_datetime).getTime() > Date.now())
      .sort((a, b) => new Date(a.pickup_datetime ?? 0).getTime() - new Date(b.pickup_datetime ?? 0).getTime())[0] ?? null;
    const future = intelligence.futureByDriver.get(driver.id) ?? null;
    const returnJourney = intelligence.journeyByDriver.get(driver.id) ?? null;
    return { driver, location, timestamp, stale, vehicle, currentJob, nextJob, future, returnJourney };
  }), [data.drivers, data.jobs, data.vehicles, fleetPresenceByDriver, intelligence.futureByDriver, intelligence.journeyByDriver, latestLocations]);

  const minVehicleValue = LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMinIndex]?.value ?? null;
  const maxVehicleValue = LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMaxIndex]?.value ?? null;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return driverRows.filter(({ driver, vehicle, currentJob, nextJob, future, returnJourney }) => {
      const text = `${driver.display_name ?? ''} ${driver.email ?? ''} ${driver.phone ?? ''} ${vehicle?.reg_plate ?? ''} ${vehicle?.type ?? ''} ${currentJob?.pickup_location ?? ''} ${currentJob?.delivery_location ?? ''} ${nextJob?.pickup_location ?? ''} ${future?.futurePosition ?? ''} ${returnJourney?.fromPostcode ?? ''} ${returnJourney?.toPostcode ?? ''}`.toLowerCase();
      if (needle && !text.includes(needle)) return false;
      if (availability !== 'all' && String(driver.availability_status ?? 'offline').toLowerCase() !== availability) return false;
      if (vehicleDropdownMode) {
        if (nearbyVehicle !== 'all' && String(vehicle?.type ?? '').toLowerCase() !== nearbyVehicle.toLowerCase()) return false;
      } else if (!vehicleMatchesMarketplaceSizeRange(vehicle?.type, minVehicleValue, maxVehicleValue)) return false;
      if (nearbyBody !== 'all' && String(vehicle?.body_type ?? '').toLowerCase() !== nearbyBody.toLowerCase()) return false;
      return true;
    });
  }, [availability, driverRows, maxVehicleValue, minVehicleValue, nearbyBody, nearbyVehicle, search, vehicleDropdownMode]);

  const filteredNearby = useMemo(() => nearbyPositions.filter((position) => {
    if (region === 'euro' && isUkCoordinate(Number(position.lat), Number(position.lng))) return false;
    if (!matchesAvailabilityFilters(position, {
      search,
      scope: 'exchange',
      vehicleType: vehicleDropdownMode ? nearbyVehicle : 'all',
      bodyType: nearbyBody,
      minPayloadKg: null,
      minPallets: null,
      tailLiftOnly: false,
    })) return false;
    return vehicleDropdownMode || vehicleMatchesMarketplaceSizeRange(position.vehicle_type, minVehicleValue, maxVehicleValue);
  }), [maxVehicleValue, minVehicleValue, nearbyBody, nearbyPositions, nearbyVehicle, region, search, vehicleDropdownMode]);

  const livePoints = useMemo<FleetMapPoint[]>(() => filtered.flatMap(({ driver, location, stale, vehicle }) => {
    if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return [];
    return [{
      driverId: driver.id,
      driverName: driver.display_name ?? driver.email ?? 'Driver',
      lat: location.lat,
      lng: location.lng,
      jobId: location.job_id,
      timestamp: location.recorded_at ?? location.updated_at,
      stale,
      vehicleType: vehicle?.type ?? null,
      bodyType: vehicle?.body_type ?? null,
      payloadKg: vehicle?.payload_kg ?? null,
      palletsCapacity: vehicle?.pallets_capacity ?? null,
      hasTailLift: vehicle?.has_tail_lift ?? null,
      locationScope: 'fleet',
    }];
  }), [filtered]);

  const nearbyPoints = useMemo<FleetMapPoint[]>(() => filteredNearby.flatMap((position, index) => {
    if (!Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return [];
    return [{
      driverId: nearbyPointKey(position, index),
      driverName: position.member_name ?? position.member_code ?? 'Exchange member',
      lat: position.lat,
      lng: position.lng,
      timestamp: position.recorded_at,
      stale: isStale(position.recorded_at),
      memberCode: position.member_code,
      vehicleType: position.vehicle_type,
      bodyType: position.body_type,
      payloadKg: position.payload_kg,
      palletsCapacity: position.pallets_capacity,
      hasTailLift: position.has_tail_lift,
      availabilityUntil: position.available_until,
      locationScope: position.scope,
      bookingHref: position.scope === 'exchange' && position.company_id
        ? `/admin/post-load?directCarrier=${encodeURIComponent(position.company_id)}`
        : null,
    }];
  }), [filteredNearby]);

  const fleetTableRows = useMemo(() => filtered.map(({ driver, vehicle, currentJob, nextJob, location, timestamp }) => [
    <div key="member"><strong style={{ display: 'block' }}>{driver.display_name ?? driver.email ?? 'Driver'}</strong><span style={{ color: '#64748b' }}>{driver.id.slice(0, 8).toUpperCase()}</span></div>,
    driver.phone ?? 'Not recorded',
    vehicle?.type?.replaceAll('_', ' ') ?? vehicle?.reg_plate ?? 'Not assigned',
    location ? <button key="location" type="button" onClick={() => setSelectedDriverId(driver.id)} style={{ border: 0, padding: 0, background: 'transparent', color: '#1d57d8', fontWeight: 800, cursor: 'pointer' }}>{location.lat.toFixed(3)}, {location.lng.toFixed(3)}</button> : 'Not tracked',
    'Not recorded',
    when(timestamp),
    currentJob
      ? `${currentJob.pickup_location ?? 'Pickup'} → ${currentJob.delivery_location ?? 'Delivery'}`
      : nextJob
        ? `Next: ${nextJob.pickup_location ?? 'Pickup'} → ${nextJob.delivery_location ?? 'Delivery'}`
        : 'No journey',
    '—',
  ]), [filtered]);

  const nearbyTableRows = useMemo(() => filteredNearby.map((position, index) => {
    const pointId = nearbyPointKey(position, index);
    return [
      <button key="member" type="button" onClick={() => setSelectedDriverId(pointId)} style={{ border: 0, padding: 0, background: 'transparent', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}><strong>{position.member_name ?? 'Exchange member'}</strong>{position.member_code ? ` (${position.member_code})` : ''}</button>,
      'Not published',
      (position.vehicle_type ?? 'Vehicle not published').replaceAll('_', ' '),
      position.distance_miles != null ? `Within ${position.distance_miles.toFixed(1)} mi` : 'Exchange area',
      'Not published',
      when(position.recorded_at),
      'Exchange availability',
      position.company_id
        ? <button key="direct" type="button" onClick={() => router.push(`/admin/post-load?directCarrier=${encodeURIComponent(position.company_id!)}`)} style={{ border: '1px solid #b8c6da', background: '#fff', color: '#174ea6', borderRadius: 4, padding: '4px 8px', fontWeight: 700, cursor: 'pointer' }}>Book Direct</button>
        : '—',
    ];
  }), [filteredNearby, router]);

  const availabilityValues = useMemo(() => [...new Set(data.drivers.map((driver) => String(driver.availability_status ?? 'offline').toLowerCase()))].sort(), [data.drivers]);
  const nearbyVehicleTypes = useMemo(() => marketplaceVehicleSizeOptions(), []);
  const nearbyBodyTypes = useMemo(() => AVAILABILITY_BODY_TYPE_OPTIONS, []);
  const visibleVehicleCount = tab === 'nearby' ? filteredNearby.length : filtered.length + (tab === 'all' ? filteredNearby.length : 0);

  // Company Admin uses the source Hercules weekly register as the primary page.
  // The existing Exchange search commands and real API remain available in a
  // separate view, rendered with the same Hercules panel and toolbar system.
  if (companyAdmin) {
    const ready=!!user?.companyId&&data.companyId===user.companyId&&!data.loading&&!unavailable(data,['drivers']);
    const exchangeReady=!!user?.companyId&&data.companyId===user.companyId&&nearbyLoadedCompany===user.companyId;
    const points=tab==='nearby'?(exchangeReady?nearbyPoints:[]):tab==='live'?(ready?livePoints:[]):[...(ready?livePoints:[]),...(exchangeReady?nearbyPoints:[])];
    const tableRows=tab==='nearby'?(exchangeReady?nearbyTableRows:[]):tab==='live'?(ready?fleetTableRows:[]):[...(ready?fleetTableRows:[]),...(exchangeReady?nearbyTableRows:[])];
    const apply=()=>{setNearbyQuery({postcode:nearbyPostcode.trim(),radius:nearbyRadius,vehicle:vehicleDropdownMode?nearbyVehicle:'all',body:nearbyBody,groupId:nearbyGroupId});if(saveAsDefault)saveDefaults()};
    const choices=(options:readonly {value:string;label:string}[])=>options.map(v=><option key={v.value} value={v.value}>{v.label}</option>);
    const liveView=<HerculesPanel className="hav-panel" title="Live and Exchange availability" description="Search recorded fleet and published Exchange positions, or book directly from an eligible member.">
      <TableToolbar search={search} onSearch={setSearch} placeholder="Member, driver, vehicle..." value={tab} onChange={setTab} filters={[{value:'all',label:'All'},{value:'live',label:'Drivers & subcontractors'},{value:'nearby',label:'Other drivers',count:exchangeReady?filteredNearby.length:null}]}/>
      <form className="hav-search-form" onSubmit={e=>{e.preventDefault();apply()}}>
       <label>Region<select value={region} onChange={e=>setRegion(e.target.value as 'uk-euro'|'euro')}><option value="uk-euro">UK &amp; Euro</option><option value="euro">Euro</option></select></label>
       <label>Location<input placeholder="Enter postcode" value={nearbyPostcode} onChange={e=>setNearbyPostcode(e.target.value)}/>{nearbyPostcodeArea&&<small>{nearbyPostcodeArea}</small>}</label>
       <label>Radius<select value={nearbyRadius} onChange={e=>setNearbyRadius(e.target.value)}>{['10','20','30','50','100','200','300'].map(v=><option key={v} value={v}>{v} miles</option>)}</select></label>
       <label>Availability status<select value={availability} onChange={e=>setAvailability(e.target.value)}>{choices([{value:'all',label:'Any'},...availabilityValues.map(v=>({value:v,label:v.replaceAll('_',' ')}))])}</select></label>
       <label>Vehicle size{vehicleDropdownMode?<select value={nearbyVehicle} onChange={e=>setNearbyVehicle(e.target.value)}>{choices([{value:'all',label:'Any vehicle'},...nearbyVehicleTypes])}</select>:<span>{LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMinIndex]?.label} - {LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMaxIndex]?.label}<input type="range" aria-label="Minimum vehicle size" min="0" max={LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length-1} value={vehicleMinIndex} onChange={e=>setVehicleMinIndex(Math.min(Number(e.target.value),vehicleMaxIndex))}/><input type="range" aria-label="Maximum vehicle size" min="0" max={LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length-1} value={vehicleMaxIndex} onChange={e=>setVehicleMaxIndex(Math.max(Number(e.target.value),vehicleMinIndex))}/></span>}<button className="hav-btn" type="button" onClick={()=>setVehicleDropdownMode(v=>!v)}>{vehicleDropdownMode?'Use size range':'Use vehicle dropdown'}</button></label>
       <label>Body type<select value={nearbyBody} onChange={e=>setNearbyBody(e.target.value)}>{choices([{value:'all',label:'Any body'},...nearbyBodyTypes])}</select></label>
       <label>Private groups<select value={nearbyGroupId} onChange={e=>setNearbyGroupId(e.target.value)}>{choices([{value:'',label:'All Exchange members'},...privateGroups.groups.filter(g=>g.allowAvailabilityVisibility).map(g=>({value:g.id,label:g.name}))])}</select><button className="hav-btn" type="button" disabled={!privateGroups.canManage} onClick={()=>router.push('/admin/marketplace/directory')}>Manage groups</button></label>
       <label className="hav-check"><input type="checkbox" checked={saveAsDefault} onChange={e=>setSaveAsDefault(e.target.checked)}/>Save as default</label>
       <div className="hav-live-actions"><button className="hav-primary" type="submit">Search</button><button className="hav-btn" type="button" onClick={clearFilters}>Clear filters</button></div>
      </form>
      {nearbyError&&<p className="hav-message" role="alert">{nearbyError}</p>}{intelligence.error&&<p className="hav-message" role="alert">{intelligence.error}</p>}{intelligence.partial&&<p className="hav-message">Some future-position or return-journey records are unavailable.</p>}{filterNotice&&<p className="hav-legend" role="status">{filterNotice}</p>}
      <div className="hav-live-actions"><span>{nearbyLoading||data.loading?'Loading...':tableRows.length+' vehicles match'}</span><button className="hav-btn" onClick={()=>router.push('/admin/fleet/drivers')}>Driver register</button><button className="hav-btn" onClick={()=>router.push('/admin/fleet/resources')}>Register vehicles</button><button className="hav-btn" onClick={()=>void refreshAll()}>Refresh</button></div>
      <div className="hav-live-map"><FleetPositionMap points={points} selectedDriverId={selectedDriverId} height={400} overviewZoom={6} onSelectPoint={point=>setSelectedDriverId(point.driverId)}/></div>
      <div className="hav-table-scroll"><table className="hav-table hav-live-table"><thead><tr>{['Member (ID)','Phone','Vehicle size','Current location','Home location','Location received','Journeys','Action'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{tableRows.map((r,i)=><tr key={i}>{r.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
      {!tableRows.length&&<p className="hav-empty" role="status">{nearbyLoading||data.loading?'Loading positions...':nearbyError||!ready?'Availability records unavailable.':'No drivers match these filters.'}</p>}
    </HerculesPanel>;
    return <CompanyAvailability drivers={ready?data.drivers:[]} ready={ready} loading={data.loading} error={data.error} refresh={()=>void refreshAll()} liveView={liveView}/>;
  }

  return (
    <PageFrame>
      <div className="xdrive-live-availability-page">
      <OperationalPageLayout
        searchPanel={
          <div style={{ display: 'grid', gap: 6 }}>
            <ActionButton tone="success" onClick={() => router.push('/admin/fleet/future-availability')}>Add Future Position</ActionButton>
            <div className="workspace-tab-strip" role="group" aria-label="Availability period" style={{ display: 'flex' }}>
              <button type="button" data-active="true">Live</button>
              <button type="button" onClick={() => router.push('/admin/fleet/future-availability')}>Future</button>
            </div>
            <OperationalFilters
              title="Search Panel"
              saveAsDefault={saveAsDefault}
              onSaveAsDefaultChange={setSaveAsDefault}
              onSearch={() => {
                setNearbyQuery({
                  postcode: nearbyPostcode.trim(),
                  radius: nearbyRadius,
                  vehicle: vehicleDropdownMode ? nearbyVehicle : 'all',
                  body: nearbyBody,
                  groupId: nearbyGroupId,
                });
                if (saveAsDefault) saveDefaults();
              }}
              onClear={clearFilters}
            >
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
                <input type="checkbox" checked={saveAsDefault} onChange={(event) => setSaveAsDefault(event.target.checked)} />
                Save as Default
              </label>
              <div role="radiogroup" aria-label="Availability region" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
                <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><input type="radio" name="availability-region" checked={region === 'uk-euro'} onChange={() => setRegion('uk-euro')} /> UK &amp; Euro</label>
                <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><input type="radio" name="availability-region" checked={region === 'euro'} onChange={() => setRegion('euro')} /> Euro</label>
              </div>
              <OperationalFilterField label="Location">
                <OperationalFilterInput value={nearbyPostcode} onChange={setNearbyPostcode} onClear={() => setNearbyPostcode('')} placeholder="Enter Location" />
                {nearbyPostcodeArea && <span className="workspace-postcode-area">{nearbyPostcodeArea}</span>}
              </OperationalFilterField>
              <OperationalFilterField label="Radius Search">
                <OperationalFilterSelect value={nearbyRadius} onChange={setNearbyRadius} options={['10','20','30','50','100','200','300'].map((value) => ({ value, label: value + ' miles' }))} />
              </OperationalFilterField>
              <OperationalFilterField label="Availability Status">
                <OperationalFilterSelect value={availability} onChange={setAvailability} options={[{ value: 'all', label: 'Any' }, ...availabilityValues.map((value) => ({ value, label: value.replaceAll('_', ' ') }))]} />
              </OperationalFilterField>
              <OperationalFilterField label="Member / Driver">
                <OperationalFilterInput value={search} onChange={setSearch} onClear={() => setSearch('')} placeholder="Member or driver" />
              </OperationalFilterField>
              <button type="button" onClick={() => setVehicleDropdownMode((current) => !current)} style={{ border: 0, background: 'transparent', color: '#1d57d8', padding: 0, fontSize: 11, textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' }}>{vehicleDropdownMode ? 'Display range version' : 'Display dropdown version'}</button>
              <OperationalFilterField label="Vehicle Size">
                {vehicleDropdownMode ? (
                  <OperationalFilterSelect value={nearbyVehicle} onChange={setNearbyVehicle} options={[{ value: 'all', label: 'Any vehicle' }, ...nearbyVehicleTypes]} />
                ) : (
                  <div className="xdrive-vehicle-size-range">
                    <div className="xdrive-vehicle-size-range__track">
                      <input className="xdrive-vehicle-size-range__input xdrive-vehicle-size-range__input--min" aria-label="Minimum vehicle size" type="range" min="0" max={Math.max(0, LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1)} value={vehicleMinIndex} onChange={(event) => { const next = Number(event.target.value); setVehicleMinIndex(Math.min(next, vehicleMaxIndex)); }} />
                      <input className="xdrive-vehicle-size-range__input xdrive-vehicle-size-range__input--max" aria-label="Maximum vehicle size" type="range" min="0" max={Math.max(0, LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length - 1)} value={vehicleMaxIndex} onChange={(event) => { const next = Number(event.target.value); setVehicleMaxIndex(Math.max(next, vehicleMinIndex)); }} />
                    </div>
                    <div className="xdrive-vehicle-size-range__labels"><span>{(LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMinIndex]?.label ?? 'Motorbike').replace('Motorbike', 'Motorcycle')} - {LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMaxIndex]?.label ?? '7.5T'}</span></div>
                  </div>
                )}
              </OperationalFilterField>
              <OperationalFilterField label="Body Type">
                <OperationalFilterSelect value={nearbyBody} onChange={setNearbyBody} options={[{ value: 'all', label: 'Any body' }, ...nearbyBodyTypes]} />
              </OperationalFilterField>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
                <input type="checkbox" checked={tab === 'live'} onChange={(event) => setTab(event.target.checked ? 'live' : 'all')} />
                My Sub-contractors
              </label>
              <div style={{ border: '1px solid #d8dee8', background: '#fff' }}>
                <div style={{ padding: '5px 7px', borderBottom: '1px solid #d8dee8', background: '#f4f6f8', fontSize: 11, fontWeight: 700 }}>Groups</div>
                <div style={{ display: 'grid', gap: 5, padding: 7 }}>
                  <OperationalFilterSelect
                    value={nearbyGroupId}
                    onChange={setNearbyGroupId}
                    options={[
                      { value: '', label: 'All Exchange members' },
                      ...privateGroups.groups.filter((group) => group.allowAvailabilityVisibility).map((group) => ({ value: group.id, label: group.name })),
                    ]}
                  />
                  <button type="button" onClick={() => router.push('/admin/marketplace/directory')} disabled={!privateGroups.canManage} style={{ border: 0, background: 'transparent', color: '#1d57d8', padding: 0, fontSize: 11, textDecoration: 'underline', cursor: privateGroups.canManage ? 'pointer' : 'default', textAlign: 'left' }}>Add / Edit Groups</button>
                </div>
              </div>
            </OperationalFilters>
          </div>
        }
      >
        <div>
          {data.error && <AlertBanner tone="warning">{data.error}</AlertBanner>}
          {intelligence.error && <AlertBanner tone="warning">{intelligence.error}</AlertBanner>}
          {intelligence.partial && (
            <AlertBanner tone="warning">Some future-position, return-journey or advertising intelligence is temporarily unavailable. Live driver availability and tracking remain available.</AlertBanner>
          )}
          {nearbyError && <AlertBanner tone="warning">{nearbyError}</AlertBanner>}
          {filterNotice && <AlertBanner tone="info">{filterNotice}</AlertBanner>}

          <Panel
            title={`Live Availability (${visibleVehicleCount} vehicles)`}
            actions={<><ActionButton tone="secondary" onClick={() => router.push('/admin/fleet/resources')}>Register your vehicles</ActionButton><ActionButton tone="secondary" onClick={() => void refreshAll()}>Refresh</ActionButton></>}
            style={{ marginBottom: 8 }}
          >
            <div className="workspace-tab-strip" style={{ display: 'flex', marginBottom: 8, overflowX: 'auto' }} role="tablist" aria-label="Availability views">
              <button type="button" role="tab" aria-selected={tab === 'all'} data-active={tab === 'all' ? 'true' : 'false'} onClick={() => setTab('all')}>All</button>
              <button type="button" role="tab" aria-selected={tab === 'live'} data-active={tab === 'live' ? 'true' : 'false'} onClick={() => setTab('live')}>Drivers &amp; Sub-contractors</button>
              <button type="button" role="tab" aria-selected={tab === 'nearby'} data-active={tab === 'nearby' ? 'true' : 'false'} onClick={() => setTab('nearby')}>Other Drivers <span style={{ marginLeft: 4 }}>{nearbyLoading ? '…' : filteredNearby.length}</span></button>
              <select aria-label="Quick Search" defaultValue="" onChange={(event) => { const value = event.target.value as Tab | ''; if (value) setTab(value); event.currentTarget.value = ''; }} style={{ minHeight: 32, border: '1px solid #cbd5e1', borderRadius: 4, background: '#fff', padding: '0 8px', font: 'inherit' }}><option value="">Quick Search</option><option value="all">All</option><option value="live">Drivers &amp; Sub-contractors</option><option value="nearby">Other Drivers</option></select>
            </div>

            {tab === 'all' || tab === 'live' ? (
              <>
                <FleetPositionMap points={tab === 'all' ? [...livePoints, ...nearbyPoints] : livePoints} selectedDriverId={selectedDriverId} height={300} />
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', minHeight: 34, padding: '6px 4px', fontSize: 12 }}>
                  <span>● Available</span>
                  <span>● Maybe Available</span>
                  <span>● Unavailable</span>
                  <span>● Unknown</span>
                  <span>● Cluster</span>
                </div>
                <DataTable
                  columns={['Member (ID)', 'Phone', 'Vehicle Size', 'Current Location', 'Home Location', 'Location Received', 'Journeys', 'Action']}
                  rows={tab === 'all' ? [...fleetTableRows, ...nearbyTableRows] : fleetTableRows}
                  empty={<EmptyState title="No drivers match these availability filters" />}
                />
              </>
            ) : (
              <>
                <FleetPositionMap points={nearbyPoints} selectedDriverId={selectedDriverId} height={300} />
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', minHeight: 34, padding: '6px 4px', fontSize: 12 }}>
                  <span>● Available</span>
                  <span>● Maybe Available</span>
                  <span>● Unavailable</span>
                  <span>● Unknown</span>
                  <span>● Cluster</span>
                </div>
                <DataTable
                  columns={['Member (ID)', 'Phone', 'Vehicle Size', 'Current Location', 'Home Location', 'Location Received', 'Journeys', 'Action']}
                  rows={nearbyTableRows}
                  empty={<EmptyState title={nearbyLoading ? 'Loading nearby Exchange availability…' : nearbyError ? 'Nearby Exchange availability unavailable' : 'No nearby Exchange vehicles'} />}
                />
              </>
            )}
          </Panel>
        </div>
      </OperationalPageLayout>
      </div>
    </PageFrame>
  );
}

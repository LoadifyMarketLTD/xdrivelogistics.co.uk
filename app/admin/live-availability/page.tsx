'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {useAuth} from '../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import CompanyAvailability from '../../components/workspace/hercules/company-availability';
import HerculesPanel from '../../components/workspace/hercules/original/components/panel';
import OriginalDataTable from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import {Button} from '../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../components/workspace/hercules/original/components/ui/native-select';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import {unavailable} from '../../components/workspace/AdminDashboardShared';
import { useRouter } from 'next/navigation';
import FleetPositionMap, { type FleetMapPoint } from '../fleet/FleetPositionMap';
import { useCompanyWorkspaceData, type WorkspaceLocation } from '../../components/workspace/useCompanyWorkspaceData';
import { useOperationsIntelligence } from '../../components/workspace/useOperationsIntelligence';
import { usePrivateNetworkGroups } from '../../components/workspace/usePrivateNetworkGroups';
import { supabase } from '../../../lib/supabaseClient';
import { AVAILABILITY_BODY_TYPE_OPTIONS, matchesAvailabilityFilters, type AvailabilityTab } from '../../../lib/availability/canonicalAvailability';
import { marketplaceVehicleSizeOptions, vehicleMatchesMarketplaceSizeRange } from '../../../lib/vehicleSizeRange';
import {AlertBanner} from '../../components/workspace/WorkspaceUI';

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
  {
    const ready=!!user?.companyId&&data.companyId===user.companyId&&!data.loading&&!unavailable(data,['drivers']);
    const exchangeReady=!!user?.companyId&&data.companyId===user.companyId&&nearbyLoadedCompany===user.companyId;
    const points=tab==='nearby'?(exchangeReady?nearbyPoints:[]):tab==='live'?(ready?livePoints:[]):[...(ready?livePoints:[]),...(exchangeReady?nearbyPoints:[])];
    const tableRows=tab==='nearby'?(exchangeReady?nearbyTableRows:[]):tab==='live'?(ready?fleetTableRows:[]):[...(ready?fleetTableRows:[]),...(exchangeReady?nearbyTableRows:[])];
    const apply=()=>{setNearbyQuery({postcode:nearbyPostcode.trim(),radius:nearbyRadius,vehicle:vehicleDropdownMode?nearbyVehicle:'all',body:nearbyBody,groupId:nearbyGroupId});if(saveAsDefault)saveDefaults()};
    const choices=(options:readonly {value:string;label:string}[])=>options.map(v=><option key={v.value} value={v.value}>{v.label}</option>);
    const liveView=<HerculesPanel bodyClassName="space-y-3 p-4" title="Live and Exchange availability" description="Search recorded fleet and published Exchange positions, or book directly from an eligible member.">
      {data.error&&<AlertBanner tone="warning">{data.error}</AlertBanner>}<TableToolbar search={search} onSearch={setSearch} placeholder="Member, driver, vehicle..." value={tab} onChange={setTab} filters={[{value:'all',label:'All'},{value:'live',label:'Drivers & subcontractors'},{value:'nearby',label:'Other drivers',count:exchangeReady?filteredNearby.length:null}]}/>
      <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={e=>{e.preventDefault();apply()}}>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Region<NativeSelect className="w-full" value={region} onChange={e=>setRegion(e.target.value as 'uk-euro'|'euro')}><option value="uk-euro">UK &amp; Euro</option><option value="euro">Euro</option></NativeSelect></label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Location<Input placeholder="Enter postcode" value={nearbyPostcode} onChange={e=>setNearbyPostcode(e.target.value)}/>{nearbyPostcodeArea&&<small>{nearbyPostcodeArea}</small>}</label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Radius<NativeSelect className="w-full" value={nearbyRadius} onChange={e=>setNearbyRadius(e.target.value)}>{['10','20','30','50','100','200','300'].map(v=><option key={v} value={v}>{v} miles</option>)}</NativeSelect></label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Availability status<NativeSelect className="w-full" value={availability} onChange={e=>setAvailability(e.target.value)}>{choices([{value:'all',label:'Any'},...availabilityValues.map(v=>({value:v,label:v.replaceAll('_',' ')}))])}</NativeSelect></label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Vehicle size{vehicleDropdownMode?<NativeSelect className="w-full" value={nearbyVehicle} onChange={e=>setNearbyVehicle(e.target.value)}>{choices([{value:'all',label:'Any vehicle'},...nearbyVehicleTypes])}</NativeSelect>:<span>{LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMinIndex]?.label} - {LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS[vehicleMaxIndex]?.label}<input type="range" aria-label="Minimum vehicle size" min="0" max={LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length-1} value={vehicleMinIndex} onChange={e=>setVehicleMinIndex(Math.min(Number(e.target.value),vehicleMaxIndex))}/><input type="range" aria-label="Maximum vehicle size" min="0" max={LIVE_AVAILABILITY_VEHICLE_SIZE_OPTIONS.length-1} value={vehicleMaxIndex} onChange={e=>setVehicleMaxIndex(Math.max(Number(e.target.value),vehicleMinIndex))}/></span>}<Button variant="secondary" type="button" onClick={()=>setVehicleDropdownMode(v=>!v)}>{vehicleDropdownMode?'Use size range':'Use vehicle dropdown'}</Button></label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Body type<NativeSelect className="w-full" value={nearbyBody} onChange={e=>setNearbyBody(e.target.value)}>{choices([{value:'all',label:'Any body'},...nearbyBodyTypes])}</NativeSelect></label>
       <label className="grid min-w-0 gap-2 text-sm font-medium">Private groups<NativeSelect className="w-full" value={nearbyGroupId} onChange={e=>setNearbyGroupId(e.target.value)}>{choices([{value:'',label:'All Exchange members'},...privateGroups.groups.filter(g=>g.allowAvailabilityVisibility).map(g=>({value:g.id,label:g.name}))])}</NativeSelect><Button variant="secondary" type="button" disabled={!privateGroups.canManage} onClick={()=>router.push('/admin/marketplace/directory')}>Manage groups</Button></label>
       <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveAsDefault} onChange={e=>setSaveAsDefault(e.target.checked)}/>Save as default</label>
       <div className="flex flex-wrap items-center gap-2"><Button variant="default" type="submit">Search</Button><Button variant="secondary" type="button" onClick={clearFilters}>Clear filters</Button></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tab==="live"} onChange={event=>setTab(event.target.checked?"live":"all")}/>My Sub-contractors</label></form>
      {tab!=='live'&&<p className="text-xs text-muted-foreground">Other members are shown in their published rounded Exchange area; driver identity is not disclosed.</p>}
      {nearbyError&&<p className="text-sm text-muted-foreground" role="alert">{nearbyError}</p>}{intelligence.error&&<p className="text-sm text-muted-foreground" role="alert">{intelligence.error}</p>}{intelligence.partial&&<p className="text-sm text-muted-foreground">Some future-position or return-journey records are unavailable.</p>}{filterNotice&&<p className="text-sm text-muted-foreground" role="status">{filterNotice}</p>}
      <div className="flex flex-wrap items-center gap-2"><Button variant="secondary" onClick={()=>router.push('/admin/fleet/future-availability')}>Add Future Position</Button><span>{nearbyLoading||data.loading?'Loading...':tableRows.length+' vehicles match'}</span><Button variant="secondary" onClick={()=>router.push('/admin/fleet/drivers')}>Driver register</Button><Button variant="secondary" onClick={()=>router.push('/admin/fleet/resources')}>Register vehicles</Button><Button variant="secondary" onClick={()=>void refreshAll()}>Refresh</Button></div>
      <div className="min-w-0 overflow-hidden rounded-lg border"><FleetPositionMap points={points} selectedDriverId={selectedDriverId} height={400} overviewZoom={6} onSelectPoint={point=>setSelectedDriverId(point.driverId)}/></div>
      <OriginalDataTable rows={tableRows.map((cells,index)=>({cells,id:index.toString()}))} columns={["Member (ID)","Phone","Vehicle size","Current location","Home location","Location received","Journeys","Action"].map((header,index)=>({key:index.toString(),header,cell:(row:{cells:typeof tableRows[number];id:string})=>row.cells[index]}))} rowKey={row=>row.id} pageSize={20} emptyTitle="No drivers match these filters"/>
      {!tableRows.length&&<p className="p-4 text-sm text-muted-foreground" role="status">{nearbyLoading||data.loading?'Loading positions...':nearbyError||!ready?'Availability records unavailable.':'No drivers match these filters.'}</p>}
    </HerculesPanel>;
    if(companyAdmin)return <CompanyAvailability drivers={ready?data.drivers:[]} ready={ready} loading={data.loading} error={data.error} refresh={()=>void refreshAll()} liveView={liveView}/>;
    return <div className="hercules-original-surface" data-hercules-live-availability><PageContainer><PageHeader eyebrow="Resources" title="Live Availability" description="Search recorded fleet and published Exchange positions." actions={<Button variant="secondary" onClick={()=>router.push('/admin/fleet/future-availability')}>Future availability</Button>}/>{liveView}</PageContainer></div>;
  }
}
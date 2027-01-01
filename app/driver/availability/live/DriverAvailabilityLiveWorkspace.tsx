'use client';


import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ProtectedRoute from '../../../components/ProtectedRoute';
import DriverNearbyMap from '../../_components/DriverNearbyMap';
import Link from 'next/link';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Button, buttonVariants } from '../../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/workspace/hercules/original/components/ui/native-select';
import { Alert } from '../../../components/workspace/hercules/original/components/ui/alert';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/workspace/hercules/original/components/ui/table';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';
import { readRouteAuthHeader } from '../../../../lib/routeAuthCookie';
import { useAuth } from '../../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../../lib/workspaceRole';
import { usePrivateNetworkGroups } from '../../../components/workspace/usePrivateNetworkGroups';
import { AVAILABILITY_BODY_TYPE_OPTIONS, matchesAvailabilityFilters } from '../../../../lib/availability/canonicalAvailability';
import { marketplaceVehicleSizeOptions } from '../../../../lib/vehicleSizeRange';
import { DRIVER_AVAILABILITY_PRESENCE_CHANGED } from '../../../hooks/useDriverAvailabilityPresencePublisher';

type Visibility = 'private' | 'fleet' | 'exchange';
type Presence = { visibility: Visibility; available_until: string; recorded_at: string };
type Audience = 'all' | 'drivers-subcontractors' | 'other-drivers';
type NearbyPosition = {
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

type NearbyResponse = {
  positions?: NearbyPosition[];
  error?: string;
};

const vehicleLabel = (value: string | null | undefined) => value
  ? value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase())
  : 'Vehicle not published';

const when = (value: string | null | undefined) => {
  if (!value) return 'Not published';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not published' : date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
};

const isDriverOrSubcontractor = (memberType: string | null | undefined) => {
  const value = String(memberType ?? '').toLowerCase();
  return ['owner_driver', 'owner driver', 'carrier', 'fleet', 'courier', 'subcontractor', 'sub-contractor'].some((token) => value.includes(token));
};

export function DriverAvailabilityLiveWorkspace({ mode: explicitMode, routeTabs }: { mode?: 'availability' | 'fleet'; routeTabs?: ReactNode } = {}) {
  const pathname = usePathname();
  const mode: 'availability' | 'fleet' = explicitMode ?? (pathname.startsWith('/driver/fleet') ? 'fleet' : 'availability');
  const router = useRouter();
  const { user } = useAuth();
  const ownerWeb=resolveWorkspaceRole(user)==='owner_driver';
  const nearbySequence=useRef(0);
  const privateGroups = usePrivateNetworkGroups(user?.companyId ?? null);
  const [presence, setPresence] = useState<Presence | null>(null);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [hours, setHours] = useState(4);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [positions, setPositions] = useState<NearbyPosition[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const [search, setSearch] = useState('');
  const [vehicle, setVehicle] = useState('all');
  const [bodyType, setBodyType] = useState('all');
  const [minPayload, setMinPayload] = useState('');
  const [minPallets, setMinPallets] = useState('');
  const [tailLiftOnly, setTailLiftOnly] = useState(false);
  const [privateGroupId, setPrivateGroupId] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [postcode, setPostcode] = useState('');
  const [postcodeArea, setPostcodeArea] = useState('');
  const [radius, setRadius] = useState('100');
  const [query, setQuery] = useState({ postcode: '', radius: '100', vehicle: 'all', body: 'all', minPayload: '', minPallets: '', tailLiftOnly: false, groupId: '' });

  const authHeader = useCallback(async () => readRouteAuthHeader(), []);

  const loadPresence = useCallback(async () => {
    const auth = await authHeader();
    if (!auth) return;
    const response = await fetch('/api/driver/availability-presence', { headers: { Authorization: auth }, cache: 'no-store' });
    const payload = await response.json().catch(() => ({})) as { active?: boolean; presence?: Presence | null };
    const nextPresence = response.ok && payload.active ? payload.presence ?? null : null;
    setPresence(nextPresence);
    if (nextPresence?.visibility) setVisibility(nextPresence.visibility);
  }, [authHeader]);

  const loadNearby = useCallback(async () => {
    const sequence=++nearbySequence.current;
    setNearbyLoading(true);
    setNearbyError('');
    const auth = await authHeader();
    if(ownerWeb&&sequence!==nearbySequence.current)return;
    if (!auth) {
      if(ownerWeb)setPositions([]);
      setNearbyError('Your session has expired.');
      setNearbyLoading(false);
      return;
    }
    const params = new URLSearchParams();
    if (query.postcode.trim()) params.set('postcode', query.postcode.trim());
    params.set('radiusMiles', query.radius);
    if (query.vehicle !== 'all') params.set('vehicleType', query.vehicle);
    if (query.body !== 'all') params.set('bodyType', query.body);
    if (query.minPayload.trim()) params.set('minPayloadKg', query.minPayload.trim());
    if (query.minPallets.trim()) params.set('minPallets', query.minPallets.trim());
    if (query.tailLiftOnly) params.set('tailLift', 'true');
    if (query.groupId) params.set('groupId', query.groupId);
    try {
      const response = await fetch(`/api/availability/nearby?${params.toString()}`, {
        headers: { Authorization: auth },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({})) as NearbyResponse;
      if(ownerWeb&&sequence!==nearbySequence.current)return;
      if (!response.ok) {
        setPositions([]);
        setNearbyError(payload.error ?? 'Live availability could not be loaded.');
      } else {
        setPositions(payload.positions ?? []);
      }
    } catch {
      if(ownerWeb&&sequence!==nearbySequence.current)return;
      setPositions([]);
      setNearbyError('Live availability could not be loaded. Check the connection and retry.');
    } finally {
      if(!ownerWeb||sequence===nearbySequence.current)setNearbyLoading(false);
    }
  }, [authHeader, query.body, query.groupId, query.minPallets, query.minPayload, query.postcode, query.radius, query.tailLiftOnly, query.vehicle,ownerWeb]);

  useEffect(() => {
    void Promise.all([loadPresence(), loadNearby()]);
  }, [loadNearby, loadPresence]);

  useEffect(() => {
    const raw = postcode.trim().toUpperCase();
    if (raw.length < 2) {
      setPostcodeArea('');
      return;
    }
    const timer = window.setTimeout(async () => {
      const compact = raw.replace(/\s+/g, '');
      const fullPostcode = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact);
      const outcode = /^[A-Z]{1,2}\d[A-Z\d]?$/.test(compact);
      if (!fullPostcode && !outcode) {
        setPostcodeArea('');
        return;
      }
      try {
        const response = await fetch(`/api/location/postcode-area?q=${encodeURIComponent(compact)}`, { cache: 'no-store' });
        if (!response.ok) {
          setPostcodeArea('');
          return;
        }
        const payload = await response.json() as { area?: string | null };
        setPostcodeArea(payload.area ?? '');
      } catch {
        setPostcodeArea('');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [postcode]);

  const start = async () => {
    if (!navigator.geolocation || busy) {
      if (!navigator.geolocation) setError('Location access is not available on this device/browser.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    navigator.geolocation.getCurrentPosition(async (position) => {
      const auth = await authHeader();
      if (!auth) { setError('Your session has expired.'); setBusy(false); return; }
      const response = await fetch('/api/driver/availability-presence', {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          visibility,
          hours,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; available_until?: string };
      if (!response.ok) setError(payload.error ?? 'Live availability could not be started.');
      else {
        setMessage(`Live availability is on until ${new Date(payload.available_until ?? Date.now()).toLocaleString('en-GB')}.`);
        window.dispatchEvent(new Event(DRIVER_AVAILABILITY_PRESENCE_CHANGED));
        await Promise.all([loadPresence(), loadNearby()]);
      }
      setBusy(false);
    }, () => {
      setError('Location permission is required to share live availability.');
      setBusy(false);
    }, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
  };

  const stop = async () => {
    setBusy(true);
    setError('');
    const auth = await authHeader();
    if (!auth) { setError('Your session has expired.'); setBusy(false); return; }
    const response = await fetch('/api/driver/availability-presence', { method: 'DELETE', headers: { Authorization: auth } });
    if (!response.ok) setError('Live availability could not be stopped.');
    else {
      setPresence(null);
      setMessage('Live availability is off.');
      window.dispatchEvent(new Event(DRIVER_AVAILABILITY_PRESENCE_CHANGED));
      await loadNearby();
    }
    setBusy(false);
  };

  const vehicleOptions = useMemo(() => marketplaceVehicleSizeOptions(), []);
  const bodyOptions = useMemo(() => AVAILABILITY_BODY_TYPE_OPTIONS, []);

  const visible = useMemo(() => positions.filter((position) => {
    if (!matchesAvailabilityFilters(position, {
      search,
      scope: 'all',
      vehicleType: vehicle,
      bodyType,
      minPayloadKg: minPayload.trim() ? Number(minPayload) : null,
      minPallets: minPallets.trim() ? Number(minPallets) : null,
      tailLiftOnly,
    })) return false;
    const driverOrSubcontractor = position.scope === 'fleet' || isDriverOrSubcontractor(position.member_type);
    if (audience === 'drivers-subcontractors' && !driverOrSubcontractor) return false;
    if (audience === 'other-drivers' && driverOrSubcontractor) return false;
    return true;
  }), [audience, bodyType, minPallets, minPayload, positions, search, tailLiftOnly, vehicle]);

  const openApproximateArea = (position: NearbyPosition) => {
    if (!Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return;
    window.open(`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lng}#map=11/${position.lat}/${position.lng}`, '_blank', 'noopener,noreferrer');
  };

  const refreshAll = () => void Promise.all([loadPresence(), loadNearby()]);

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-live-availability>
        <PageContainer className="max-w-none">
          <PageHeader eyebrow="Resources" title={mode==='fleet'?'My Fleet':'Live Availability'} description="Recorded availability and privacy-rounded positions for your authorized network." actions={<Button variant="secondary" onClick={refreshAll} disabled={busy||nearbyLoading}>{nearbyLoading?'Refreshing...':'Refresh'}</Button>} toolbar={routeTabs ?? <nav className="flex flex-wrap gap-2" aria-label={mode==='fleet'?'My Fleet workspace':'Availability tools'}>{(mode==='fleet'?[['/driver/fleet','Fleet Availability'],['/driver/vehicles','Vehicles'],['/driver/drivers-vehicles','Drivers & Vehicles'],['/driver/freight-vision','Tracking']]:[['/driver/availability/live','Live'],['/driver/availability','Future & Schedule'],['/driver/nearby',"Who's Nearby"]]).map(([href,label])=><Link key={href} href={href} className={buttonVariants({variant:pathname===href?'default':'secondary',size:'sm'})} aria-current={pathname===href?'page':undefined}>{label}</Link>)}</nav>}/>
          <div className="grid gap-3 lg:grid-cols-[380px_1fr]">
          <Panel title="Search Panel" bodyClassName="space-y-3 p-4">



            <div className="rounded-xl border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <strong>Share availability</strong>
                <StatusBadge tone={presence?'success':'neutral'}>{presence?'ON':'OFF'}</StatusBadge>
              </div>
              {presence && <span className="text-xs text-muted-foreground">Until {when(presence.available_until)}</span>}
            </div>

            <label className="flex flex-col gap-1 text-sm">
              <span>Visibility</span>
              <NativeSelect value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)} disabled={busy || Boolean(presence)}>
                <NativeSelectOption value="private">Private</NativeSelectOption>
                <NativeSelectOption value="fleet">My Fleet only</NativeSelectOption>
                <NativeSelectOption value="exchange">Fleet + Exchange area</NativeSelectOption>
              </NativeSelect>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span>Auto-off</span>
              <NativeSelect value={hours} onChange={(event) => setHours(Number(event.target.value))} disabled={busy || Boolean(presence)}>
                <NativeSelectOption value={1}>1 hour</NativeSelectOption>
                <NativeSelectOption value={4}>4 hours</NativeSelectOption>
                <NativeSelectOption value={8}>8 hours</NativeSelectOption>
              </NativeSelect>
            </label>

            <div className="flex flex-wrap gap-2">
              {!presence ? (
                <Button type="button" variant="positive" onClick={() => void start()} disabled={busy}>Start live availability</Button>
              ) : (
                <Button type="button" variant="danger" onClick={() => void stop()} disabled={busy}>Stop live availability</Button>
              )}
            </div>

            <label className="flex flex-col gap-1 text-sm">
              <span>Location</span>
              <Input value={postcode} onChange={(event) => setPostcode(event.target.value)} placeholder="Enter Location" />
              {postcodeArea && <span className="text-xs text-muted-foreground">{postcodeArea}</span>}
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span>Radius Search</span>
              <NativeSelect value={radius} onChange={(event) => setRadius(event.target.value)}>
                {['10', '20', '30', '50', '100', '200', '300'].map((value) => <NativeSelectOption key={value} value={value}>{value} miles</NativeSelectOption>)}
              </NativeSelect>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span>Member / Vehicle</span>
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, member ID or vehicle" />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              <span>Vehicle Size</span>
              <NativeSelect value={vehicle} onChange={(event) => setVehicle(event.target.value)}>
                <NativeSelectOption value="all">Any vehicle</NativeSelectOption>
                {vehicleOptions.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
              </NativeSelect>
            </label>

            <label className="flex flex-col gap-1 text-sm"><span>Body type</span><NativeSelect value={bodyType} onChange={(event) => setBodyType(event.target.value)}><NativeSelectOption value="all">Any body</NativeSelectOption>{bodyOptions.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}</NativeSelect></label>
            <label className="flex flex-col gap-1 text-sm"><span>Min payload (kg)</span><Input type="number" min="0" value={minPayload} onChange={(event) => setMinPayload(event.target.value)} placeholder="Any" /></label>
            <label className="flex flex-col gap-1 text-sm"><span>Min pallets</span><Input type="number" min="0" value={minPallets} onChange={(event) => setMinPallets(event.target.value)} placeholder="Any" /></label>
            <label className="flex flex-col gap-1 text-sm"><span>Equipment</span><span><input type="checkbox" checked={tailLiftOnly} onChange={(event) => setTailLiftOnly(event.target.checked)} /> Tail lift required</span></label>
            <label className="flex flex-col gap-1 text-sm"><span>Private Group</span><NativeSelect value={privateGroupId} onChange={(event) => setPrivateGroupId(event.target.value)}><NativeSelectOption value="">All Exchange members</NativeSelectOption>{privateGroups.groups.filter((group) => group.allowAvailabilityVisibility).map((group) => <NativeSelectOption key={group.id} value={group.id}>{group.name} ({group.members.length})</NativeSelectOption>)}</NativeSelect></label>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="positive" onClick={() => setQuery({ postcode: postcode.trim(), radius, vehicle, body: bodyType, minPayload, minPallets, tailLiftOnly, groupId: privateGroupId })}>Find Nearest</Button>
              <Button type="button" variant="secondary" onClick={() => { setPostcode(''); setPostcodeArea(''); setRadius('100'); setQuery({ postcode: '', radius: '100', vehicle: 'all', body: 'all', minPayload: '', minPallets: '', tailLiftOnly: false, groupId: '' }); setSearch(''); setVehicle('all'); setBodyType('all'); setMinPayload(''); setMinPallets(''); setTailLiftOnly(false); setPrivateGroupId(''); setAudience('all'); }}>Clear filters</Button>
            </div>
          </Panel>
          <section className="min-w-0 space-y-4">
            {message && <Alert role="status">{message}</Alert>}
            {error && <Alert variant="destructive">{error}</Alert>}
            {nearbyError && <Alert variant="destructive">{nearbyError}</Alert>}

            <Panel title={mode==='fleet'?'My Fleet':'Live Availability'} description={visible.length+' vehicles'} actions={<>{mode==='fleet'&&<Button variant="positive" size="sm" onClick={()=>router.push('/driver/availability')}>Add Future Position</Button>}<StatusBadge tone={presence?'success':'neutral'}>{presence?'Live Availability On':'Live Availability Off'}</StatusBadge></>} bodyClassName="p-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label={mode==='fleet'?'My Fleet audience':'Availability audience'}>{([{value:'all',label:'All'},{value:'drivers-subcontractors',label:'Drivers & Sub-contractors'},{value:'other-drivers',label:'Other Drivers'}] as const).map(item=><Button key={item.value} size="sm" variant={audience===item.value?'default':'secondary'} aria-pressed={audience===item.value} onClick={()=>setAudience(item.value)}>{item.label}</Button>)}</div>
            </Panel>

            <Panel><div className="h-[520px] w-full">
              <DriverNearbyMap
                points={visible.map((position) => ({
                  companyId: position.company_id,
                  memberName: position.scope === 'fleet' ? 'My Fleet' : position.member_name ?? 'Exchange member',
                  memberCode: position.member_code ?? null,
                  lat: position.lat,
                  lng: position.lng,
                  vehicleType: position.vehicle_type ?? null,
                  payloadKg: position.payload_kg ?? null,
                  palletsCapacity: position.pallets_capacity ?? null,
                  recordedAt: position.recorded_at ?? null,
                }))}
              />
            </div></Panel>

            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <StatusBadge tone="success">Available</StatusBadge>
              <StatusBadge tone="warning">Maybe Available</StatusBadge>
              <StatusBadge tone="danger">Unavailable</StatusBadge>
              <StatusBadge tone="neutral">Unknown</StatusBadge>
              <span><b>{visible.length}</b>Visible</span>
            </div>

            <Panel><Table>
                <TableHeader>
                  <TableRow><TableHead>Member (ID)</TableHead><TableHead>Vehicle Size</TableHead><TableHead>Current Location</TableHead><TableHead>Location Received</TableHead><TableHead>Available Until</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((position, index) => (
                    <TableRow key={`${position.company_id ?? 'fleet'}:${position.vehicle_type ?? 'vehicle'}:${position.recorded_at ?? index}`}>
                      <TableCell><b>{position.scope === 'fleet' ? 'My Fleet' : position.member_name ?? 'Exchange member'}</b><span>{position.member_code ? `Member ID ${position.member_code}` : position.member_type ?? (position.scope === 'fleet' ? 'Own company resource' : 'Trading member')}</span></TableCell>
                      <TableCell>{vehicleLabel(position.vehicle_type)}<span>{position.body_type ? `${vehicleLabel(position.body_type)} · ` : ''}{position.payload_kg != null ? `${position.payload_kg} kg` : 'Capacity not published'}{position.pallets_capacity != null ? ` · ${position.pallets_capacity} pallets` : ''}{position.has_tail_lift === true ? ' · Tail lift' : ''}</span></TableCell>
                      <TableCell>{position.distance_miles != null ? `${position.distance_miles.toFixed(1)} miles from search` : 'Privacy-rounded area'}</TableCell>
                      <TableCell>{when(position.recorded_at)}</TableCell>
                      <TableCell>{when(position.available_until)}</TableCell>
                      <TableCell><StatusBadge tone="success">Available</StatusBadge></TableCell>
                      <TableCell><Button type="button" variant="secondary" size="sm" onClick={() => openApproximateArea(position)}>View Map</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></Panel>

            {!nearbyLoading && visible.length === 0 && (
              <div className="rounded-xl border bg-card p-6 text-center text-sm"><b>No live availability matches these filters</b><span>Start sharing your own availability or broaden the Exchange search filters.</span></div>
            )}
          </section>
        </div>
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

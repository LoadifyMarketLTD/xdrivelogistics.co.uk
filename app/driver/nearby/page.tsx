'use client';

import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import DriverIntegratedNav from '../_components/DriverIntegratedNav';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { StatusBadge } from '../../components/workspace/WorkspaceUI';
import DriverNearbyMap from '../_components/DriverNearbyMap';
import { useAuth } from '../../components/AuthContext';
import { AVAILABILITY_BODY_TYPE_OPTIONS, matchesAvailabilityFilters } from '../../../lib/availability/canonicalAvailability';
import { usePrivateNetworkGroups } from '../../components/workspace/usePrivateNetworkGroups';
import { marketplaceVehicleSizeOptions } from '../../../lib/vehicleSizeRange';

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
};

type NearbyResponse = { positions?: NearbyPosition[]; error?: string };

const freshness = (value: string | null | undefined) => {
  if (!value) return { label: 'No timestamp', tone: 'grey' as const };
  const stamp = new Date(value).getTime();
  if (!Number.isFinite(stamp)) return { label: 'Timestamp unavailable', tone: 'grey' as const };
  const minutes = Math.max(0, Math.round((Date.now() - stamp) / 60_000));
  if (minutes <= 5) return { label: `${minutes}m ago`, tone: 'green' as const };
  if (minutes <= 20) return { label: `${minutes}m ago`, tone: 'blue' as const };
  return { label: minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`, tone: 'orange' as const };
};

const vehicleLabel = (value: string | null | undefined) => value
  ? value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase())
  : 'Vehicle not published';

export default function DriverNearbyPage() {
  const router = useRouter();
  const { user } = useAuth();
  const privateGroups = usePrivateNetworkGroups(user?.companyId ?? null);
  const [positions, setPositions] = useState<NearbyPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [vehicle, setVehicle] = useState('all');
  const [bodyType, setBodyType] = useState('all');
  const [minPayload, setMinPayload] = useState('');
  const [minPallets, setMinPallets] = useState('');
  const [tailLiftOnly, setTailLiftOnly] = useState(false);
  const [privateGroupId, setPrivateGroupId] = useState('');
  const [postcode, setPostcode] = useState('');
  const [postcodeArea, setPostcodeArea] = useState('');
  const [radius, setRadius] = useState('100');
  const [query, setQuery] = useState({ postcode: '', radius: '100', vehicle: 'all', body: 'all', minPayload: '', minPallets: '', tailLiftOnly: false, groupId: '' });
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [audience, setAudience] = useState<'all' | 'drivers-subcontractors' | 'other-drivers'>('all');

  const loadNearby = useCallback(async () => {
    setLoading(true);
    setError('');
    const token = readRouteAuthAccessToken();
    if (!token) {
      setPositions([]);
      setError('Nearby Exchange availability could not be verified because your session is unavailable.');
      setLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams();
      if (query.postcode.trim()) params.set('postcode', query.postcode.trim());
      params.set('radiusMiles', query.radius);
      params.set('scope', 'exchange');
      if (query.vehicle !== 'all') params.set('vehicleType', query.vehicle);
      if (query.body !== 'all') params.set('bodyType', query.body);
      if (query.minPayload.trim()) params.set('minPayloadKg', query.minPayload.trim());
      if (query.minPallets.trim()) params.set('minPallets', query.minPallets.trim());
      if (query.tailLiftOnly) params.set('tailLift', 'true');
      if (query.groupId) params.set('groupId', query.groupId);
      const response = await fetch(`/api/availability/nearby?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({})) as NearbyResponse;
      if (!response.ok) {
        setPositions([]);
        setError(payload.error ?? 'Nearby Exchange availability could not be loaded.');
      } else {
        setPositions((payload.positions ?? []).filter((position) => position.scope === 'exchange'));
      }
    } catch {
      setPositions([]);
      setError('Nearby Exchange availability could not be loaded. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [query.body, query.groupId, query.minPallets, query.minPayload, query.postcode, query.radius, query.tailLiftOnly, query.vehicle]);

  useEffect(() => { void loadNearby(); }, [loadNearby]);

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

  const vehicleOptions = useMemo(() => marketplaceVehicleSizeOptions(), []);
  const bodyOptions = useMemo(() => AVAILABILITY_BODY_TYPE_OPTIONS, []);
  const visible = useMemo(() => positions.filter((position) => {
    if (!matchesAvailabilityFilters(position, {
      search,
      scope: 'exchange',
      vehicleType: vehicle,
      bodyType,
      minPayloadKg: minPayload.trim() ? Number(minPayload) : null,
      minPallets: minPallets.trim() ? Number(minPallets) : null,
      tailLiftOnly,
    })) return false;
    const memberType = String(position.member_type ?? '').trim().toLowerCase();
    const driverOrSubcontractor = ['owner_driver', 'owner driver', 'carrier', 'fleet', 'courier', 'subcontractor', 'sub-contractor']
      .some((token) => memberType.includes(token));
    if (audience === 'drivers-subcontractors' && !driverOrSubcontractor) return false;
    if (audience === 'other-drivers' && driverOrSubcontractor) return false;
    return true;
  }), [audience, bodyType, minPallets, minPayload, positions, search, tailLiftOnly, vehicle]);

  const openApproximateArea = (position: NearbyPosition) => {
    if (!Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return;
    window.open(`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lng}#map=11/${position.lat}/${position.lng}`, '_blank', 'noopener,noreferrer');
  };

  const openVisibleMap = () => {
    const mapped = visible.filter((position) => Number.isFinite(position.lat) && Number.isFinite(position.lng));
    const lat = mapped.length ? mapped.reduce((sum, position) => sum + position.lat, 0) / mapped.length : 54.5;
    const lng = mapped.length ? mapped.reduce((sum, position) => sum + position.lng, 0) / mapped.length : -3.0;
    const zoom = mapped.length <= 1 ? 11 : mapped.length <= 6 ? 8 : 6;
    window.open(`https://www.openstreetmap.org/#map=${zoom}/${lat}/${lng}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <PageContainer>
        <PageHeader registerHeader title="Who's Nearby" description="Find exchange-visible vehicle capacity by location and vehicle." actions={<Button variant="secondary" type="button" onClick={openVisibleMap}>Open map in new window</Button>} /><div className="grid min-w-0 gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
          <aside><Panel title="Search Panel" bodyClassName="space-y-3 p-3">

            <div className="space-y-1"><span className="block text-sm font-medium">Scope</span><NativeSelect defaultValue="UK only"><option>UK only</option></NativeSelect></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Location</span><Input value={postcode} onChange={(event) => setPostcode(event.target.value)} placeholder="Enter Location" />{postcodeArea && <span className="text-xs text-muted-foreground">{postcodeArea}</span>}</div>
            <div className="space-y-1"><span className="block text-sm font-medium">Radius</span><NativeSelect value={radius} onChange={(event) => setRadius(event.target.value)}>{['10','20','30','50','100','200','300'].map((value) => <option key={value} value={value}>{value} mi</option>)}</NativeSelect></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Member / Vehicle</span><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, member ID or vehicle" /></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Vehicle Size</span><NativeSelect value={vehicle} onChange={(event) => setVehicle(event.target.value)}><option value="all">Any vehicle</option>{vehicleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Body type</span><NativeSelect value={bodyType} onChange={(event) => setBodyType(event.target.value)}><option value="all">Any body</option>{bodyOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Min payload (kg)</span><Input type="number" min="0" value={minPayload} onChange={(event) => setMinPayload(event.target.value)} placeholder="Any" /></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Min pallets</span><Input type="number" min="0" value={minPallets} onChange={(event) => setMinPallets(event.target.value)} placeholder="Any" /></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Equipment</span><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tailLiftOnly} onChange={(event) => setTailLiftOnly(event.target.checked)} />Tail lift required</label></div>
            <div className="space-y-1"><span className="block text-sm font-medium">Private Group</span><NativeSelect value={privateGroupId} onChange={(event) => setPrivateGroupId(event.target.value)}><option value="">All Exchange members</option>{privateGroups.groups.filter((group) => group.allowAvailabilityVisibility).map((group) => <option key={group.id} value={group.id}>{group.name} ({group.members.length})</option>)}</NativeSelect></div>
            <div className="space-y-1"><Button type="button" onClick={() => setQuery({ postcode: postcode.trim(), radius, vehicle, body: bodyType, minPayload, minPallets, tailLiftOnly, groupId: privateGroupId })} disabled={loading}>{loading ? 'Refreshing…' : 'Search'}</Button> <Button variant="secondary" type="button" onClick={() => { setSearch(''); setVehicle('all'); setBodyType('all'); setMinPayload(''); setMinPallets(''); setTailLiftOnly(false); setPrivateGroupId(''); setPostcode(''); setPostcodeArea(''); setRadius('100'); setAudience('all'); setQuery({ postcode: '', radius: '100', vehicle: 'all', body: 'all', minPayload: '', minPallets: '', tailLiftOnly: false, groupId: '' }); }}>Clear</Button></div>
          </Panel></aside>
          <main className="min-w-0 space-y-4">
            {error && <div className="rounded-lg border border-destructive p-3 text-destructive">{error}</div>}
            <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant={viewMode === 'map' ? 'default' : 'secondary'} onClick={() => setViewMode('map')}>Map View</Button>
            <Button type="button" variant={viewMode === 'list' ? 'default' : 'secondary'} onClick={() => setViewMode('list')}>List View</Button>
            <span className="text-sm text-muted-foreground">{visible.length} visible position{visible.length === 1 ? '' : 's'}</span>
            </div>
            <DriverIntegratedNav label="Availability tools" items={[{ href: '/driver/availability/live', label: 'Live' }, { href: '/driver/availability', label: 'Future & Schedule' }, { href: '/driver/nearby', label: "Who's Nearby" }]} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={audience === 'all' ? 'default' : 'secondary'} onClick={() => setAudience('all')}>All</Button>
              <Button type="button" variant={audience === 'drivers-subcontractors' ? 'default' : 'secondary'} onClick={() => setAudience('drivers-subcontractors')}>Drivers & Sub-contractors</Button>
              <Button type="button" variant={audience === 'other-drivers' ? 'default' : 'secondary'} onClick={() => setAudience('other-drivers')}>Other Drivers</Button>
            </div>
            <div className="grid min-w-0 gap-4">
              <div className={viewMode === 'list' ? "hidden" : "h-[520px] overflow-hidden rounded-xl border"}>
                {viewMode === 'map' && (
                  <DriverNearbyMap
                    points={visible.map((position) => ({
                      companyId: position.company_id,
                      memberName: position.member_name ?? 'Exchange member',
                      memberCode: position.member_code ?? null,
                      lat: position.lat,
                      lng: position.lng,
                      vehicleType: position.vehicle_type ?? null,
                      payloadKg: position.payload_kg ?? null,
                      palletsCapacity: position.pallets_capacity ?? null,
                      recordedAt: position.recorded_at ?? null,
                    }))}
                  />
                )}
              </div>
              <Panel>
                <div className="overflow-auto">
                  <Table className="min-w-[1050px]">
                    <TableHeader><TableRow><TableHead>Member (ID)</TableHead><TableHead>Vehicle Size</TableHead><TableHead>Current Location</TableHead><TableHead>Home Location</TableHead><TableHead>Location Received</TableHead><TableHead>Journeys</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {visible.map((position, index) => {
                        const fresh = freshness(position.recorded_at);
                        return <TableRow key={`${position.company_id ?? 'member'}:${position.vehicle_type ?? 'vehicle'}:${position.recorded_at ?? index}`}>
                          <TableCell><b>{position.company_id ? <MemberIdentityLink companyId={position.company_id}>{position.member_name ?? 'Exchange member'}</MemberIdentityLink> : position.member_name ?? 'Exchange member'}</b><span className="block text-xs text-muted-foreground">{position.member_code ? `Member ID ${position.member_code}` : position.member_type ?? 'Trading member'}</span></TableCell>
                          <TableCell>{vehicleLabel(position.vehicle_type)}<span className="block text-xs text-muted-foreground">{position.body_type ? `${vehicleLabel(position.body_type)} · ` : ''}{position.payload_kg != null ? `${position.payload_kg} kg` : 'Capacity not published'}{position.pallets_capacity != null ? ` · ${position.pallets_capacity} pallets` : ''}{position.has_tail_lift === true ? ' · Tail lift' : ''}</span></TableCell>
                          <TableCell><span className="text-muted-foreground">Privacy-rounded area</span></TableCell>
                          <TableCell>Not published</TableCell>
                          <TableCell>{fresh.label}</TableCell>
                          <TableCell>—</TableCell>
                          <TableCell><StatusBadge value="Available" tone="green" /></TableCell>
                          <TableCell><div className="flex flex-wrap gap-1"><Button variant="secondary" size="sm" type="button" onClick={() => openApproximateArea(position)}>View Map</Button>{user?.canCommercialBid === true && position.company_id ? <Button variant="secondary" size="sm" type="button" onClick={() => router.push(`/driver/post-load?directCarrier=${encodeURIComponent(position.company_id!)}`)}>Book Direct</Button> : null}</div></TableCell>
                        </TableRow>;
                      })}
                    </TableBody>
                  </Table>
                </div>
                {!loading && visible.length === 0 && <div className="flex flex-col gap-1 p-4 text-sm text-muted-foreground"><b>No nearby exchange vehicles</b><span>No trading member is publishing exchange-visible availability for these filters.</span></div>}
              </Panel>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span>Available</span>
              <span>Maybe Available</span>
              <span>Unavailable</span>
              <span>Unknown</span>
              <span><i className="mr-1 font-semibold">{visible.length}</i>Visible</span>
            </div>
            <div className="text-xs text-muted-foreground">Availability from drivers, future positions and approved tracking sources</div>
          </main>
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}

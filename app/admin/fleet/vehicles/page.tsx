'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../../lib/workspaceRole';
import HerculesFleetRegister, { HerculesFleetProfile } from '../../../components/workspace/hercules/fleet-register';
import HerculesFleet from '../../../components/workspace/hercules/fleet';
import { supabase } from '../../../../lib/supabaseClient';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import { useFleetAvailabilityPresence } from '../../../components/workspace/useFleetAvailabilityPresence';
import FleetPositionMap, { type FleetMapPoint } from '../FleetPositionMap';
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
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

type Audience = 'all' | 'drivers-subcontractors' | 'other-drivers';
type ExchangePosition = {
  company_id?: string | null;
  member_name?: string | null;
  member_code?: string | null;
  member_type?: string | null;
  scope?: string | null;
  lat?: number | null;
  lng?: number | null;
  vehicle_type?: string | null;
  body_type?: string | null;
  payload_kg?: number | null;
  pallets_capacity?: number | null;
  has_tail_lift?: boolean | null;
  available_until?: string | null;
  recorded_at?: string | null;
};

const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
const when = (value: string | null | undefined) => {
  if (!value) return 'Not published';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Not published'
    : parsed.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
};

export default function FleetVehiclesPage() {
  const {user}=useAuth();
  return <ScopedFleetVehicles key={JSON.stringify([user?.id,user?.companyId])}/>;
}
function ScopedFleetVehicles() {
  const router = useRouter();
  const {user}=useAuth();
  const workspaceRole = user?.workspaceRole ?? resolveWorkspaceRole(user);
  const canUseSharedFleetRegister = ['company_admin', 'company_owner', 'carrier_admin', 'fleet_manager', 'dispatcher'].includes(workspaceRole);
  const [fleetView,setFleetView]=useState<'register'|'live'>('register');
  const [profile,setProfile]=useState<{kind:'driver'|'vehicle';id:string}|null>(null);
  const raw = useCompanyWorkspaceData();
  const scopeReady = !!user?.companyId && raw.companyId === user.companyId;
  const data = scopeReady ? raw : {...raw,companyId:null,drivers:[],vehicles:[],jobs:[],locations:[],vehicleDocuments:[],driverDocuments:[]};
  const presence = useFleetAvailabilityPresence(data.companyId);
  const [audience, setAudience] = useState<Audience>('all');
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('all');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [exchangePositions, setExchangePositions] = useState<ExchangePosition[]>([]);
  const [exchangeLoading, setExchangeLoading] = useState(false);
  const [exchangeError, setExchangeError] = useState('');

  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);

  const loadExchange = useCallback(async () => {
    if (!scopeReady) {setExchangePositions([]);return;}
    setExchangeLoading(true);
    setExchangeError('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token?.trim();
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/availability/nearby', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({})) as { positions?: ExchangePosition[]; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Exchange availability could not be loaded.');
      setExchangePositions((payload.positions ?? []).filter((position) =>
        position.scope !== 'fleet' || !position.company_id || position.company_id !== data.companyId));
    } catch (reason) {
      setExchangePositions([]);
      setExchangeError(reason instanceof Error ? reason.message : 'Exchange availability could not be loaded.');
    } finally {
      setExchangeLoading(false);
    }
  }, [data.companyId,scopeReady]);

  useEffect(() => { void loadExchange(); }, [loadExchange]);

  const ownPoints = useMemo<FleetMapPoint[]>(() => presence.points.map((point) => {
    const driver = driverById.get(point.driverId);
    const timestampMs = point.recordedAt ? new Date(point.recordedAt).getTime() : Number.NaN;
    return {
      driverId: point.driverId,
      driverName: driver?.display_name ?? driver?.email ?? 'Fleet driver',
      lat: point.lat,
      lng: point.lng,
      timestamp: point.recordedAt,
      stale: !Number.isFinite(timestampMs) || Date.now() - timestampMs > 20 * 60_000,
    };
  }), [driverById, presence.points]);

  const otherPoints = useMemo<FleetMapPoint[]>(() => exchangePositions.flatMap((position, index) => {
    const lat = Number(position.lat);
    const lng = Number(position.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    const timestampMs = position.recorded_at ? new Date(position.recorded_at).getTime() : Number.NaN;
    return [{
      driverId: `exchange-${position.company_id ?? index}`,
      driverName: position.member_name ?? position.member_code ?? 'Exchange member',
      lat,
      lng,
      timestamp: position.recorded_at ?? null,
      stale: !Number.isFinite(timestampMs) || Date.now() - timestampMs > 20 * 60_000,
    }];
  }), [exchangePositions]);

  const mapPoints = audience === 'drivers-subcontractors'
    ? ownPoints
    : audience === 'other-drivers'
      ? otherPoints
      : [...ownPoints, ...otherPoints];

  const filteredVehicles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.vehicles.filter((vehicle) => {
      const driver = vehicle.assigned_driver_id ? driverById.get(vehicle.assigned_driver_id) : undefined;
      if (availability !== 'all' && normalise(driver?.availability_status) !== availability) return false;
      if (!needle) return true;
      return `${vehicle.make ?? ''} ${vehicle.model ?? ''} ${vehicle.reg_plate ?? ''} ${vehicle.type ?? ''} ${driver?.display_name ?? ''} ${driver?.email ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [availability, data.vehicles, driverById, search]);

  const visibleExchange = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return exchangePositions.filter((position) => !needle || `${position.member_name ?? ''} ${position.member_code ?? ''} ${position.vehicle_type ?? ''} ${position.body_type ?? ''}`
      .toLowerCase()
      .includes(needle));
  }, [exchangePositions, search]);

  const refreshAll = async () => {
    await Promise.all([data.refresh(), presence.refresh(), loadExchange()]);
  };

  if(workspaceRole==='company_admin')return <HerculesFleet key={data.companyId??'unresolved'} companyAdmin data={data} onNavigate={path=>router.push(path)} onRefresh={()=>void refreshAll()} onOpen={(kind,id)=>setProfile({kind,id})} tools={<details className="rounded-lg border p-3 space-y-3"><summary className="cursor-pointer text-sm font-medium">Fleet tools</summary><nav className="flex flex-wrap gap-2" aria-label="Fleet tools">{[['/admin/vehicles','Manage vehicles'],['/admin/drivers?manage=1','Manage drivers'],['/admin/fleet/resources','Assignments & resources'],['/admin/live-availability','Live availability'],['/admin/fleet/future-availability','Future positions'],['/admin/fleet/positions','Live map'],['/admin/fleet/maintenance','Maintenance'],['/admin/documents','Compliance'],['/admin/team','Team & roles'],['/admin/fleet/managers','Fleet managers'],['/admin/dispatchers','Dispatchers'],['/admin/fleet','Fleet dashboard']].map(([href,label])=><Button variant="secondary" type="button" key={href} onClick={()=>router.push(href)}>{label}</Button>)}</nav></details>}>{profile&&data.companyId===user?.companyId&&<HerculesFleetProfile key={data.companyId+':'+profile.kind+':'+profile.id} data={data} profile={profile} onClose={()=>setProfile(null)}/>}</HerculesFleet>;
  if(canUseSharedFleetRegister&&fleetView==='register')return <HerculesFleetRegister key={data.companyId??'unresolved'} data={data} onLive={()=>setFleetView('live')}/>;
  return (
    <div className="hercules-original-surface"><PageContainer><PageHeader
      title="My Fleet"
      description="Live and future fleet capacity, vehicle assignment and operational availability."
      actions={<><Button type="button" onClick={() => router.push('/admin/vehicles')}>+ Add Vehicle</Button><Button variant="secondary" type="button" onClick={() => void refreshAll()} disabled={data.loading || presence.loading || exchangeLoading}>{data.loading || presence.loading || exchangeLoading ? 'Refreshing...' : 'Refresh'}</Button></>} />
      {canUseSharedFleetRegister&&<div className="flex flex-wrap gap-2" role="group" aria-label="Fleet views"><Button variant="secondary" type="button" aria-pressed={fleetView==='register'} data-active={String(fleetView==='register')} onClick={()=>setFleetView('register')}>Fleet Register</Button><Button variant="secondary" type="button" aria-pressed={fleetView==='live'} data-active={String(fleetView==='live')} onClick={()=>setFleetView('live')}>Live Availability</Button></div>}
      {<>
      {presence.error && <Alert><AlertDescription>{presence.error}</AlertDescription></Alert>}
      {exchangeError && <Alert><AlertDescription>{exchangeError}</AlertDescription></Alert>}

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-lg border bg-card p-3" aria-label="My Fleet search panel">
          <div className="mb-3 text-sm font-semibold">Search Panel</div>
          <div className="flex flex-col gap-3">
            <Button variant="default" size="sm" onClick={() => router.push('/admin/fleet/future-availability')}>Add Future Position</Button>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Fleet availability period" style={{ display: 'flex' }}>
              <Button variant="secondary" type="button" data-active="true" onClick={() => router.push('/admin/fleet/vehicles')}>Live</Button>
              <Button variant="secondary" type="button" onClick={() => router.push('/admin/fleet/future-availability')}>Future</Button>
            </div>
            <label>SEARCH<Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Member, driver or vehicle" /></label>
            <label>AVAILABILITY<NativeSelect className="w-full" value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="all">Any</option><option value="available">Available</option><option value="busy">Busy</option><option value="offline">Offline</option></NativeSelect></label>
            <Button variant="secondary" size="sm" onClick={() => { setSearch(''); setAvailability('all'); }}>Clear</Button>
            <Button variant="secondary" size="sm" onClick={() => void refreshAll()} disabled={data.loading || presence.loading || exchangeLoading}>{data.loading || presence.loading || exchangeLoading ? 'Refreshing…' : 'Refresh'}</Button>
          </div>
        </aside>

        <main style={{ minWidth: 0 }}>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="My Fleet audience" style={{ display: 'flex', overflowX: 'auto', marginBottom: 8 }}>
            <Button variant="secondary" type="button" role="tab" aria-selected={audience === 'all'} data-active={audience === 'all' ? 'true' : 'false'} onClick={() => setAudience('all')}>All</Button>
            <Button variant="secondary" type="button" role="tab" aria-selected={audience === 'drivers-subcontractors'} data-active={audience === 'drivers-subcontractors' ? 'true' : 'false'} onClick={() => setAudience('drivers-subcontractors')}>Drivers &amp; Sub-contractors</Button>
            <Button variant="secondary" type="button" role="tab" aria-selected={audience === 'other-drivers'} data-active={audience === 'other-drivers' ? 'true' : 'false'} onClick={() => setAudience('other-drivers')}>Other Drivers</Button>
          </div>

          <Panel title={`Live Availability (${mapPoints.length} vehicles)`}>
            <FleetPositionMap points={mapPoints} selectedDriverId={selectedDriverId} />
          </Panel>

          {audience === 'other-drivers' ? (
            <Panel title={`Other Drivers (${visibleExchange.length})`}>
              <OriginalDataTable
                rowKey={row => row.id} columns={['Member', 'Vehicle', 'Payload', 'Pallets', 'Tail lift', 'Available until', 'Position'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:ReactNode[]})=>row.cells[index]}))}
                rows={visibleExchange.map((position, index) => {
                  const id = `exchange-${position.company_id ?? index}`;
                  return {id:id+":"+index,cells:[
                    <strong key="member">{position.member_name ?? position.member_code ?? 'Exchange member'}</strong>,
                    (position.vehicle_type ?? 'Vehicle not published').replaceAll('_', ' '),
                    position.payload_kg != null ? `${position.payload_kg} kg` : 'Not published',
                    position.pallets_capacity ?? '—',
                    position.has_tail_lift == null ? 'Not published' : position.has_tail_lift ? 'Yes' : 'No',
                    when(position.available_until),
                    <Button key="position" variant="secondary" size="sm" onClick={() => setSelectedDriverId(id)}>View Map</Button>,
                  ]};
                })}
                emptyTitle="No other drivers match the current filters"
              />
            </Panel>
          ) : (
            <Panel title="Fleet availability">
              <OriginalDataTable
                rowKey={row => row.id} columns={['Driver', 'Phone', 'Vehicle Size', 'Vehicle', 'Current Position', 'Location Received', 'Availability'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:ReactNode[]})=>row.cells[index]}))}
                rows={filteredVehicles.map((vehicle) => {
                  const driver = vehicle.assigned_driver_id ? driverById.get(vehicle.assigned_driver_id) : undefined;
                  const publishedPresence = vehicle.assigned_driver_id ? presence.byDriverId.get(vehicle.assigned_driver_id) : undefined;
                  const driverAvailable = normalise(driver?.status) === 'active' && normalise(driver?.availability_status) === 'available';
                  const availableNow = Boolean(driverAvailable && publishedPresence);
                  const availabilityLabel = availableNow
                    ? 'Available'
                    : !driver
                      ? 'Unassigned'
                      : driverAvailable
                        ? 'Available · no live position'
                        : driver.availability_status ?? 'Offline';
                  const positionLabel = publishedPresence
                    ? `${publishedPresence.lat.toFixed(4)}, ${publishedPresence.lng.toFixed(4)}`
                    : 'Not published';
                  return {id:vehicle.id,cells:[
                    <strong key="driver">{driver?.display_name ?? driver?.email ?? 'Unassigned'}</strong>,
                    driver?.phone ?? 'Not recorded',
                    (publishedPresence?.vehicleType ?? vehicle.type ?? 'Not specified').replace(/_/g, ' '),
                    vehicle.reg_plate ?? ([vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Not recorded'),
                    publishedPresence
                      ? <Button variant="secondary" key="position" type="button" style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', font: 'inherit', color: 'inherit', textDecoration: 'underline' }} onClick={() => setSelectedDriverId(vehicle.assigned_driver_id ?? null)}>{positionLabel}</Button>
                      : positionLabel,
                    publishedPresence?.recordedAt ? when(publishedPresence.recordedAt) : 'Not published',
                    <OriginalStatusBadge key="availability" tone={availableNow ? 'success' : driverAvailable ? 'warning' : 'neutral'}>{availabilityLabel}</OriginalStatusBadge>,
                  ]};
                })}
                emptyTitle="No fleet availability matches the current filters"
              />
            </Panel>
          )}
        </main>
      </div>
      </>}
    </PageContainer></div>
  );
}

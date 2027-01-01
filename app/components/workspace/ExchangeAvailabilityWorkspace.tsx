'use client';


import { useCallback, useEffect, useMemo, useState } from 'react';
import FleetPositionMap, { type FleetMapPoint } from '../../admin/fleet/FleetPositionMap';
import ProtectedRoute from '../ProtectedRoute';
import { supabase } from '../../../lib/supabaseClient';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import DataTable, { type Column } from './hercules/original/components/data-table';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';
import { Alert } from './hercules/original/components/ui/alert';
import './hercules/original/hercules-source-scoped.css';

type Audience = 'customer' | 'broker';
type ExchangePosition = {
  company_id: string | null;
  member_name?: string | null;
  member_code?: string | null;
  scope: 'exchange';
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

export default function ExchangeAvailabilityWorkspace({ audience }: { audience: Audience }) {
  const [positions, setPositions] = useState<ExchangePosition[]>([]);
  const [postcode, setPostcode] = useState('');
  const [radius, setRadius] = useState('30');
  const [tailLift, setTailLift] = useState(false);
  const [search, setSearch] = useState({ postcode: '', radius: '30', tailLift: false });
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Session expired. Please sign in again.');
      const params = new URLSearchParams({ scope: 'exchange', radiusMiles: search.radius });
      if (search.postcode) params.set('postcode', search.postcode);
      if (search.tailLift) params.set('tailLift', 'true');
      const response = await fetch(`/api/availability/nearby?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({})) as { positions?: ExchangePosition[]; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Availability could not be loaded.');
      setPositions((payload.positions ?? []).filter((point) => point.scope === 'exchange'));
    } catch (reason) {
      setPositions([]);
      setError(reason instanceof Error ? reason.message : 'Availability could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const points = useMemo<FleetMapPoint[]>(() => positions.flatMap((p, index) => {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || p.lat < -90 || p.lat > 90 || p.lng < -180 || p.lng > 180) return [];
    const timestamp = p.recorded_at ? new Date(p.recorded_at).getTime() : Number.NaN;
    return [{
      driverId: `exchange-${index}`,
      driverName: p.member_name ?? 'Exchange member',
      lat: p.lat,
      lng: p.lng,
      timestamp: p.recorded_at,
      stale: !Number.isFinite(timestamp) || Date.now() - timestamp > 5 * 60_000,
      memberCode: p.member_code,
      vehicleType: p.vehicle_type,
      bodyType: p.body_type,
      payloadKg: p.payload_kg,
      palletsCapacity: p.pallets_capacity,
      hasTailLift: p.has_tail_lift,
      availabilityUntil: p.available_until,
      locationScope: 'exchange',
      bookingHref: p.company_id ? `/${audience}/post-load?directCarrier=${encodeURIComponent(p.company_id)}` : null,
    }];
  }), [audience, positions]);

  const rows=positions.map((position,index)=>({position,index}));
  const columns:Column<(typeof rows)[number]>[]=[
    {key:'member',header:'Exchange member',cell:r=><strong>{r.position.member_name||'Exchange member'}</strong>},
    {key:'vehicle',header:'Vehicle',cell:r=>[r.position.member_code,r.position.vehicle_type?.replaceAll('_',' '),r.position.body_type?.replaceAll('_',' ')].filter(Boolean).join(' · ')||'Not supplied'},
    {key:'area',header:'Approximate area',cell:r=>r.position.distance_miles!=null?'Approximately '+r.position.distance_miles.toFixed(1)+' miles from search':'Approximate published area'},
    {key:'recorded',header:'Last received',cell:r=>r.position.recorded_at?new Date(r.position.recorded_at).toLocaleString('en-GB'):'Not supplied'},
    {key:'action',header:'Actions',cell:r=><div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="secondary" onClick={()=>setSelected('exchange-'+r.index)}>View location</Button>{r.position.company_id&&<a className="text-sm font-semibold text-primary underline" href={'/'+audience+'/post-load?directCarrier='+encodeURIComponent(r.position.company_id)}>Book Direct</a>}</div>}
  ];
  return <ProtectedRoute><div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Freight exchange" title="Live Availability" description="Published Exchange vehicles only. Locations are approximate, time-limited and shared by participating carriers. Booking requires separate commercial confirmation." actions={<Button variant="secondary" disabled={loading} onClick={()=>void refresh()}>Refresh</Button>}/>
    <Panel title="Search published availability" bodyClassName="p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5 text-sm">Location / postcode<Input value={postcode} onChange={event=>setPostcode(event.target.value)} placeholder="UK postcode or outcode"/></label>
        <label className="grid gap-1.5 text-sm">Radius (miles)<NativeSelect value={radius} onChange={event=>setRadius(event.target.value)}>{['10','30','50','100','200'].map(value=><NativeSelectOption key={value} value={value}>{value}</NativeSelectOption>)}</NativeSelect></label>
        <label className="flex items-center gap-2 text-sm"><input className="size-4 accent-primary" type="checkbox" checked={tailLift} onChange={event=>setTailLift(event.target.checked)}/> Tail lift required</label>
        <Button variant="positive" onClick={()=>setSearch({postcode:postcode.trim(),radius,tailLift})}>Search</Button>
        <Button variant="secondary" onClick={()=>{setPostcode('');setRadius('30');setTailLift(false);setSearch({postcode:'',radius:'30',tailLift:false});}}>Clear</Button>
      </div>
    </Panel>
    {error&&<Alert>{error}</Alert>}
    <Panel title="Available Exchange vehicles" description={loading?'Checking published availability...':error?'Availability unavailable':positions.length+' available Exchange vehicle(s)'} bodyClassName="p-3"><FleetPositionMap points={points} selectedDriverId={selected} height={380}/></Panel>
    <Panel title="Published vehicle register">
      <DataTable rows={rows} columns={columns} rowKey={r=>'exchange-'+r.index} emptyTitle={loading?'Checking published availability...':error?'Availability unavailable':'No published vehicles match this search'} emptyDescription="Try a larger radius or check again later."/>
    </Panel>
  </PageContainer></div></ProtectedRoute>;
}
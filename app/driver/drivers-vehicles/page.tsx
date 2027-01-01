'use client';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import { StatusBadge } from '../../components/workspace/WorkspaceUI';
import { VehicleRegisterShell } from '../../components/workspace/VehicleRegisterShell';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';

type VehicleRow = {
  id: string;
  type: string | null;
  reg_plate: string | null;
  make: string | null;
  model: string | null;
  payload_kg: number | null;
  pallets_capacity: number | null;
  has_tail_lift: boolean | null;
  assigned_driver_id: string | null;
};

const vehicleName = (vehicle: VehicleRow) =>
  [vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.reg_plate || 'Vehicle';
export default function DriverDriversVehiclesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const ownerWeb=resolveWorkspaceRole(user)==='owner_driver';
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [canonicalVehicleId, setCanonicalVehicleId] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'users' | 'vehicles' | 'tracking'>('users');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const token = readRouteAuthAccessToken();
    if (!token) {
      setError('Your session has expired.');
      setLoading(false);
      return;
    }
    const response = await fetch('/api/driver/vehicles', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const payload = await response.json().catch(() => ({})) as { vehicles?: VehicleRow[]; canonicalVehicleId?: string | null; canManageVehicles?: boolean; error?: string };
    if (!response.ok) {
      setVehicles([]);
      setError(payload.error ?? 'Vehicle data could not be loaded.');
    } else {
      setVehicles(payload.vehicles ?? []);
      setCanonicalVehicleId(payload.canonicalVehicleId ?? null);
      setCanManage(payload.canManageVehicles === true);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return vehicles;
    return vehicles.filter((vehicle) => [vehicle.reg_plate, vehicle.make, vehicle.model, vehicle.type]
      .filter(Boolean).join(' ').toLowerCase().includes(needle));
  }, [search, vehicles]);

  const trackedCount = canonicalVehicleId ? 1 : 0;
  const canManageDrivers = user?.ownerDriverWorkspace === true;

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <VehicleRegisterShell
        title="Drivers & Vehicles"
        subtitle="Driver, vehicle, tracking and document resources."
        actions={<>
          {canManageDrivers && <Button variant="secondary" size="sm" type="button" onClick={() => router.push('/driver/drivers')}>Add Driver</Button>}
          <Button variant="secondary" size="sm" type="button" className="inline-flex items-center rounded-full border px-4 py-2 text-sm font-semibold text-primary hover:bg-muted" disabled={!canManage} onClick={() => router.push('/driver/vehicles?action=add')}>+ Add Vehicle</Button>
        </>}
      >
        {error && <div className="rounded-lg border p-3 text-sm" style={{ marginBottom: 8, backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c' }}>{error}</div>}

        <section className="rounded-xl border bg-card p-4" style={{ marginBottom: 8, padding: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,1fr) auto', gap: 8, alignItems: 'end' }}>
            <label style={{ display: 'grid', gap: 4, color: '#64748b', fontSize: 11, fontWeight: 700 }}>SEARCH
              <Input style={{ minHeight: 32, border: '1px solid #cfd7e3', borderRadius: 4, padding: '5px 8px' }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Driver, vehicle, registration" />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" type="button" data-active={tab === 'users'} onClick={() => setTab('users')}>Users / Drivers</Button>
              <Button variant="secondary" size="sm" type="button" data-active={tab === 'vehicles'} onClick={() => setTab('vehicles')}>Company Vehicles</Button>
              <Button variant="secondary" size="sm" type="button" data-active={tab === 'tracking'} onClick={() => setTab('tracking')}>Vehicle Tracking</Button>
            </div>
          </div>
        </section>

        {tab === 'users' && <section className="rounded-xl border bg-card p-4" aria-label="Users and drivers">
          {ownerWeb&&<div className="mb-3 flex flex-wrap items-center gap-3 text-sm"><strong>Driver resources</strong><a href="/driver/documents">Open documents register</a><a href="/driver/event-log">Open event log</a></div>}<div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead>Mobile Access</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>
            <TableRow><TableCell><b>{user?.email ?? 'Current driver'}</b></TableCell><TableCell>{user?.ownerDriverWorkspace ? 'Workspace Owner' : 'Driver'}</TableCell><TableCell>{ownerWeb?(user?.appAccess===true?"Enabled":user?.appAccess===false?"Disabled":"Unverified"):"Enabled"}</TableCell><TableCell><StatusBadge value={ownerWeb?(user?.driverStatus??"Unverified"):"Active"} tone={ownerWeb&&user?.driverStatus!=="active"?"grey":"green"} /></TableCell><TableCell><Button variant="secondary" size="sm" type="button" onClick={() => router.push('/driver/account')}>Manage</Button></TableCell></TableRow>
          </TableBody></Table></div>
        </section>}

        {tab === 'vehicles' && <section className="rounded-xl border bg-card p-4" aria-label="Company vehicles">
          {loading ? <div className="p-8 text-center text-sm text-muted-foreground" style={{ padding: '3rem', textAlign: 'center' }}>Loading...</div> : visible.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground" style={{ padding: '3rem', textAlign: 'center' }}>No vehicle records match the current filter.</div> :
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Vehicle</TableHead><TableHead>Size / Type</TableHead><TableHead>Payload</TableHead><TableHead>Pallets</TableHead><TableHead>Tail Lift</TableHead><TableHead>Assignment</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>
            {visible.map((vehicle) => <TableRow key={vehicle.id}><TableCell><b>{vehicleName(vehicle)}</b><div style={{ color: '#64748b' }}>{vehicle.reg_plate ?? 'Registration not supplied'}</div></TableCell><TableCell>{VEHICLE_TYPE_LABELS[vehicle.type ?? ''] ?? vehicle.type?.replace(/_/g, ' ') ?? 'Not supplied'}</TableCell><TableCell>{vehicle.payload_kg != null ? vehicle.payload_kg + ' kg' : 'Not supplied'}</TableCell><TableCell>{vehicle.pallets_capacity ?? '-'}</TableCell><TableCell>{vehicle.has_tail_lift == null ? 'Not supplied' : vehicle.has_tail_lift ? 'Yes' : 'No'}</TableCell><TableCell>{vehicle.id === canonicalVehicleId ? <StatusBadge value="Canonical active" tone="green" /> : vehicle.assigned_driver_id === driverId ? <StatusBadge value="Assigned" tone="blue" /> : <StatusBadge value="Fleet record" />}</TableCell><TableCell><Button variant="secondary" size="sm" type="button" onClick={() => router.push('/driver/vehicles')}>Open</Button></TableCell></TableRow>)}
          </TableBody></Table></div>}
        </section>}

        {tab === 'tracking' && <section className="rounded-xl border bg-card p-4" aria-label="Vehicle tracking">
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm"><strong>Vehicle Tracking</strong>{ownerWeb&&<Button variant="secondary" size="sm" type="button" onClick={()=>router.push("/driver/freight-vision")}>Open verified live tracking</Button>}<span style={{ color: '#64748b' }}>{ownerWeb?trackedCount+' canonical vehicle association (not a live GPS signal)':trackedCount+' canonical tracked signal'}</span></div>
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Vehicle</TableHead><TableHead>Tracking</TableHead></TableRow></TableHeader><TableBody>
            {vehicles.map((vehicle) => <TableRow key={vehicle.id}><TableCell><b>{vehicle.reg_plate ?? vehicleName(vehicle)}</b><div style={{ color: '#64748b' }}>{vehicleName(vehicle)}</div></TableCell><TableCell><StatusBadge value={vehicle.id === canonicalVehicleId ? (ownerWeb?'Assigned canonical vehicle':'Canonical') : (ownerWeb?'No verified tracking status':'No live signal')} tone={vehicle.id === canonicalVehicleId ? 'green' : 'grey'} /></TableCell></TableRow>)}
          </TableBody></Table></div>
        </section>}
      </VehicleRegisterShell>
    </ProtectedRoute>
  );
}

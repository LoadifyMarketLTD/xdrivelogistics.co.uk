'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { readRouteAuthHeader } from '../../../lib/routeAuthCookie';
import { VEHICLE_GROUPS, VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/workspace/hercules/original/components/ui/table';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

type VehicleRow = {
  id: string;
  type: string | null;
  reg_plate: string | null;
  make: string | null;
  model: string | null;
  payload_kg: number | null;
  pallets_capacity: number | null;
  has_tail_lift: boolean | null;
  has_straps: boolean | null;
  has_blankets: boolean | null;
  assigned_driver_id: string | null;
};

type VehicleForm = {
  type: string;
  reg_plate: string;
  make: string;
  model: string;
  payload_kg: string;
  pallets_capacity: string;
  has_tail_lift: boolean;
  has_straps: boolean;
  has_blankets: boolean;
};

const EMPTY_FORM: VehicleForm = {
  type: 'van_large', reg_plate: '', make: '', model: '', payload_kg: '', pallets_capacity: '',
  has_tail_lift: false, has_straps: false, has_blankets: false,
};

export default function DriverVehiclesPage() {
  const { user } = useAuth();
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [canonicalVehicleId, setCanonicalVehicleId] = useState<string | null>(null);
  const [canonicalVehicleSignalAvailable, setCanonicalVehicleSignalAvailable] = useState(true);
  const [canManageVehicles, setCanManageVehicles] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VehicleForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);

  const getAuthHeader = useCallback(async () => readRouteAuthHeader(), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const auth = await getAuthHeader();
    if (!auth) {
      setError('Your session has expired. Sign in again to view vehicle information.');
      setLoading(false);
      return;
    }

    const response = await fetch('/api/driver/vehicles', { headers: { Authorization: auth } });
    const payload = (await response.json().catch(() => ({}))) as {
      vehicles?: VehicleRow[];
      canonicalVehicleId?: string | null;
      canonicalVehicleSignalAvailable?: boolean;
      canManageVehicles?: boolean;
      error?: string;
    };

    if (!response.ok) setError(payload.error || 'Vehicle data could not be loaded.');
    else {
      setVehicles(payload.vehicles ?? []);
      setCanonicalVehicleId(payload.canonicalVehicleId ?? null);
      setCanonicalVehicleSignalAvailable(payload.canonicalVehicleSignalAvailable !== false);
      setCanManageVehicles(payload.canManageVehicles === true);
      if (payload.canManageVehicles !== true) {
        setShowForm(false);
        setEditingId(null);
      }
    }
    setLoading(false);
  }, [getAuthHeader]);

  useEffect(() => { if (user) void load(); }, [load, user]);

  useEffect(() => {
    if (canManageVehicles && new URLSearchParams(window.location.search).get('action') === 'add') {
      setEditingId(null); setForm(EMPTY_FORM); setShowForm(true);
    }
  }, [canManageVehicles]);

  const assignedVehicles = useMemo(
    () => driverId ? vehicles.filter((vehicle) => vehicle.assigned_driver_id === driverId) : [],
    [driverId, vehicles],
  );
  const canonicalVehicle = useMemo(
    () => vehicles.find((vehicle) => vehicle.id === canonicalVehicleId) ?? null,
    [canonicalVehicleId, vehicles],
  );

  const startAdd = () => {
    if (!canManageVehicles) return;
    setEditingId(null); setForm(EMPTY_FORM); setShowForm(true); setNotice(''); setError('');
  };
  const startEdit = (vehicle: VehicleRow) => {
    if (!canManageVehicles) return;
    setEditingId(vehicle.id);
    setForm({
      type: vehicle.type ?? 'van_large', reg_plate: vehicle.reg_plate ?? '', make: vehicle.make ?? '', model: vehicle.model ?? '',
      payload_kg: vehicle.payload_kg != null ? String(vehicle.payload_kg) : '',
      pallets_capacity: vehicle.pallets_capacity != null ? String(vehicle.pallets_capacity) : '',
      has_tail_lift: vehicle.has_tail_lift ?? false, has_straps: vehicle.has_straps ?? false, has_blankets: vehicle.has_blankets ?? false,
    });
    setShowForm(true); setNotice(''); setError('');
  };
  const cancelForm = () => { setShowForm(false); setEditingId(null); setForm(EMPTY_FORM); };
  const setField = (field: keyof VehicleForm, value: string | boolean) => setForm((previous) => ({ ...previous, [field]: value }));

  const save = async () => {
    if (!canManageVehicles) { setError('Your company fleet is managed by an owner/admin or fleet manager.'); return; }
    if (!form.type) { setError('Vehicle type is required.'); return; }
    setSaving(true); setError(''); setNotice('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Your session has expired.'); setSaving(false); return; }
    const payload = {
      type: form.type,
      reg_plate: form.reg_plate.trim().toUpperCase() || undefined,
      make: form.make.trim() || undefined,
      model: form.model.trim() || undefined,
      payload_kg: form.payload_kg ? Number.parseInt(form.payload_kg, 10) : undefined,
      pallets_capacity: form.pallets_capacity ? Number.parseInt(form.pallets_capacity, 10) : undefined,
      has_tail_lift: form.has_tail_lift, has_straps: form.has_straps, has_blankets: form.has_blankets,
    };
    const isEdit = Boolean(editingId);
    const response = await fetch('/api/driver/vehicles', {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(isEdit ? { ...payload, id: editingId } : payload),
    });
    setSaving(false);
    if (!response.ok) {
      const responsePayload = await response.json().catch(() => ({})) as { error?: string };
      setError(responsePayload.error || (isEdit ? 'Vehicle changes could not be saved.' : 'The vehicle could not be added.'));
      return;
    }
    setNotice(isEdit ? 'Vehicle updated successfully.' : 'Vehicle added successfully.'); cancelForm(); await load();
  };

  const deactivate = async (vehicleId: string) => {
    if (!canManageVehicles) { setError('Assignment changes are managed by your company.'); return; }
    if (!window.confirm('Unassign this vehicle from your driver profile?')) return;
    setDeactivatingId(vehicleId); setError(''); setNotice('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Your session has expired.'); setDeactivatingId(null); return; }
    const response = await fetch('/api/driver/vehicles', {
      method: 'PATCH', headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleId, action: 'deactivate' }),
    });
    setDeactivatingId(null);
    if (!response.ok) {
      const responsePayload = await response.json().catch(() => ({})) as { error?: string };
      setError(responsePayload.error || 'The assigned vehicle could not be removed.'); return;
    }
    setNotice('Assigned vehicle removed.'); await load();
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-vehicles><PageContainer>
        <PageHeader eyebrow="Resources" title="My Vehicle" description={vehicles.length+' vehicles � '+assignedVehicles.length+' assigned � '+(canonicalVehicle?'1 active':'no active vehicle')} actions={<><Button variant="secondary" onClick={()=>void load()} disabled={loading}>Refresh</Button>{canManageVehicles&&!showForm&&<Button onClick={startAdd}>+ Add Vehicle</Button>}</>}/>

          {error && <Alert variant="destructive">{error}</Alert>}
          {notice && <Alert role="status">{notice}</Alert>}
          {!canonicalVehicleSignalAvailable && <Alert>Canonical active-vehicle signal is temporarily unavailable. Vehicle records remain visible.</Alert>}

          {showForm && canManageVehicles && (
            <Panel title={editingId ? 'Edit vehicle' : 'Add vehicle'} bodyClassName="p-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-sm">Vehicle Type<NativeSelect value={form.type} onChange={(event) => setField('type', event.target.value)}>{VEHICLE_GROUPS.flatMap(([, options]) => options).map(([label,value]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></label>
                <label className="flex flex-col gap-1 text-sm">Registration<Input value={form.reg_plate} onChange={(event) => setField('reg_plate', event.target.value)} /></label>
                <label className="flex flex-col gap-1 text-sm">Make<Input value={form.make} onChange={(event) => setField('make', event.target.value)} /></label>
                <label className="flex flex-col gap-1 text-sm">Model<Input value={form.model} onChange={(event) => setField('model', event.target.value)} /></label>
                <label className="flex flex-col gap-1 text-sm">Payload (kg)<Input type="number" value={form.payload_kg} onChange={(event) => setField('payload_kg', event.target.value)} /></label>
                <label className="flex flex-col gap-1 text-sm">Pallets<Input type="number" value={form.pallets_capacity} onChange={(event) => setField('pallets_capacity', event.target.value)} /></label>
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <label><input type="checkbox" checked={form.has_tail_lift} onChange={(event) => setField('has_tail_lift', event.target.checked)} /> Tail lift</label>
                <label><input type="checkbox" checked={form.has_straps} onChange={(event) => setField('has_straps', event.target.checked)} /> Straps</label>
                <label><input type="checkbox" checked={form.has_blankets} onChange={(event) => setField('has_blankets', event.target.checked)} /> Blankets</label>
                <span className="flex-1" />
                <Button type="button" variant="secondary" onClick={cancelForm}>Cancel</Button>
                <Button type="button" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update Vehicle' : 'Add Vehicle'}</Button>
              </div>
            </Panel>
          )}

          <Panel title="Vehicle directory">
            {loading ? (
              <div className="p-10 text-center text-sm text-muted-foreground">Loading...</div>
            ) : vehicles.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                <p>{canManageVehicles ? 'No vehicles yet. Add your first vehicle.' : 'No vehicle is assigned to this Driver profile.'}</p>
              </div>
            ) : (
              <Table>
                  <TableHeader><TableRow>{['Reg Plate','Type','Make / Model','Payload (kg)','Equipment','Status','Actions'].map((heading)=><TableHead key={heading}>{heading}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>
                    {vehicles.map((vehicle) => {
                      const assigned = Boolean(driverId) && vehicle.assigned_driver_id === driverId;
                      const canonical = vehicle.id === canonicalVehicleId;
                      const equipment = [vehicle.has_tail_lift && 'Tail lift', vehicle.has_straps && 'Straps', vehicle.has_blankets && 'Blankets'].filter(Boolean).join(' · ') || 'Standard';
                      return <TableRow key={vehicle.id}>
                        <TableCell style={{ fontWeight: 700 }}>{vehicle.reg_plate ?? '—'}</TableCell>
                        <TableCell>{VEHICLE_TYPE_LABELS[vehicle.type ?? ''] ?? vehicle.type?.replace(/_/g, ' ') ?? 'Unknown'}</TableCell>
                        <TableCell>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}</TableCell>
                        <TableCell>{vehicle.payload_kg != null ? vehicle.payload_kg : '—'}</TableCell>
                        <TableCell>{equipment}</TableCell>
                        <TableCell><StatusBadge tone={canonical?'success':assigned?'primary':'neutral'}>{canonical?'Active':assigned?'Assigned':'Recorded'}</StatusBadge></TableCell>
                        <TableCell><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" size="sm" onClick={()=>startEdit(vehicle)} disabled={!canManageVehicles}>Edit</Button>{assigned && canManageVehicles && <Button type="button" variant="secondary" size="sm" onClick={()=>void deactivate(vehicle.id)} disabled={deactivatingId===vehicle.id}>{deactivatingId === vehicle.id ? 'Removing…' : 'Unassign'}</Button>}</div></TableCell>
                      </TableRow>;
                    })}
                  </TableBody>
                </Table>
            )}
          </Panel>
      </PageContainer></div>
    </ProtectedRoute>
  );
}

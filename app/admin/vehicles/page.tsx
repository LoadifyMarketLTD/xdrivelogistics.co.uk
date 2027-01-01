'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { Vehicle, VehicleType, Company } from '../../../lib/types/database';
import { isMissingColumnError } from '../../../lib/supabaseSchemaCompat';
import { logRuntimeProof } from '../../../lib/runtimeProof';

import { useAdminCompanyContext } from '../_hooks/useAdminCompanyContext';
import { getAccessToken } from '../_lib/getAccessToken';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Switch } from '../../components/workspace/hercules/original/components/ui/switch';
import { Field, FieldLabel } from '../../components/workspace/hercules/original/components/ui/field';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/workspace/hercules/original/components/ui/dialog';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

const VEHICLE_TYPES: VehicleType[] = ['bicycle', 'motorbike', 'car', 'van_small', 'van_large', 'luton', 'truck_7_5t', 'truck_18t', 'artic'];

interface DriverOption { id: string; display_name: string; }
type AdvertisingState = 'none' | 'exchange' | 'partner';
const isAdvertisingState = (value: unknown): value is AdvertisingState =>
  value === 'none' || value === 'exchange' || value === 'partner';

export default function VehiclesPage() {
  const handledEdit=useRef('');
  const { user } = useAuth();
  const { companyId, companyResolved, companyError } = useAdminCompanyContext();  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [formData, setFormData] = useState({ type: 'van_large' as VehicleType, reg_plate: '', make: '', model: '', manufacture_year: '', payload_kg: '', has_tail_lift: false, assigned_driver_id: '' });
  const [editData, setEditData] = useState({ type: 'van_large' as VehicleType, reg_plate: '', make: '', model: '', manufacture_year: '', payload_kg: '', has_tail_lift: false, assigned_driver_id: '' });
  const [error, setError] = useState('');
  const [editError, setEditError] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [advertisingUpdating, setAdvertisingUpdating] = useState<Record<string, boolean>>({});
  const [advertisingFeedback, setAdvertisingFeedback] = useState<Record<string, { tone: 'success' | 'error'; message: string }>>({});
  const [advertisingStateAvailable, setAdvertisingStateAvailable] = useState(true);
  const VEHICLES_PER_PAGE = 12;
  const [vehiclePage, setVehiclePage] = useState(0);
  const isDriverWorkspace = user?.role === 'driver' || user?.ownerDriverWorkspace === true;

  const loadVehicles = async () => {
    setLoading(true);
    if (!isSupabaseConfigured) { setLoading(false); return; }
    if (!companyId) { setVehicles([]); setLoading(false); return; }
    setAdvertisingStateAvailable(true);
    const selectColumns = 'id, company_id, type, advertising_state, reg_plate, make, model, manufacture_year, payload_kg, has_tail_lift, assigned_driver_id, created_at';
    const legacySelectColumns = 'id, company_id, vehicle_type, advertising_state, reg_plate, make, model, manufacture_year, payload_kg, has_tail_lift, assigned_driver_id, created_at';
    const query = supabase
      .from('vehicles')
      .select(selectColumns)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    let { data, error } = await query;
    if (error && isMissingColumnError(error, 'vehicles', 'advertising_state')) {
      setAdvertisingStateAvailable(false);
      setVehicles([]);
      setError('Vehicle advertising contract is not installed in this environment yet.');
      setLoading(false);
      return;
    }
    if (error && isMissingColumnError(error, 'vehicles', 'type')) {
      const legacyResult = await supabase
        .from('vehicles')
        .select(legacySelectColumns)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      data = ((legacyResult.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
        ...row,
        type: (row.vehicle_type as VehicleType | undefined) ?? 'van_large',
        advertising_state: isAdvertisingState(row.advertising_state) ? row.advertising_state : 'none',
      })) as unknown as Vehicle[];
      error = legacyResult.error;
    }
    // If manufacture_year column not yet present, retry without it
    if (error && isMissingColumnError(error, 'vehicles', 'manufacture_year')) {
      const fallbackResult = await supabase
        .from('vehicles')
        .select('id, company_id, type, advertising_state, reg_plate, make, model, payload_kg, has_tail_lift, assigned_driver_id, created_at')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      data = fallbackResult.data as Vehicle[] | null;
      error = fallbackResult.error;
    }
    if (!error && data) setVehicles(data as Vehicle[]);
    setLoading(false);
  };

  const loadCompanies = async () => {
    if (!isSupabaseConfigured || !companyId) return;
    const { data, error } = await supabase.from('companies').select('id, name').eq('id', companyId).order('name');
    if (error) { console.error('Failed to load companies:', error.message); return; }
    if (data) setCompanies(data as Company[]);
  };

  const loadDrivers = async () => {
    if (!isSupabaseConfigured || !companyId) return;
    let query = supabase
      .from('drivers')
      .select('id, display_name')
      .eq('company_id', companyId)
      .or('status.eq.active,and(status.eq.inactive,driver_type.eq.company_driver)')
      .order('display_name');
    let { data, error } = await query;

    if (error && isMissingColumnError(error, 'drivers', 'status')) {
      query = supabase
        .from('drivers')
        .select('id, display_name')
        .eq('company_id', companyId)
        .order('display_name');
      ({ data, error } = await query);
    }

    if (error) {
      console.error('Failed to load vehicle drivers:', error.message);
      return;
    }
    if (data) setDrivers(data as DriverOption[]);
  };

  useEffect(() => {
    if (!companyResolved) return;
    if (!companyId) {
      setVehicles([]);
      setDrivers([]);
      setCompanies([]);
      setLoading(false);
      return;
    }
    loadVehicles();
    loadCompanies();
    loadDrivers();
  }, [companyResolved, companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!formData.assigned_driver_id) return;
    if (drivers.some((driver) => driver.id === formData.assigned_driver_id)) return;
    setFormData((prev) => ({ ...prev, assigned_driver_id: '' }));
  }, [drivers, formData.assigned_driver_id]);
  useEffect(() => {
    setVehiclePage(0);
  }, [vehicles.length]);

  const handleCreate = async () => {
    if (!companyId) { setError('Company is required'); return; }
    if (!isSupabaseConfigured) { setError('Supabase is not configured'); return; }
    const payloadKg = formData.payload_kg ? Number.parseFloat(formData.payload_kg) : null;
    if (payloadKg !== null && (!Number.isFinite(payloadKg) || payloadKg < 0)) {
      setError('Payload must be a valid positive number.');
      return;
    }
    setCreating(true);
    try {
      const assignedDriverId = !isDriverWorkspace && drivers.some((driver) => driver.id === formData.assigned_driver_id)
        ? formData.assigned_driver_id
        : '';
      const insertPayload: Record<string, string | number | boolean | null> = {
        ...formData,
        company_id: companyId,
        advertising_state: 'none',
        type: formData.type,
        vehicle_type: formData.type,
        reg_plate: formData.reg_plate.trim() || null,
        // legacy alias used by some production DB builds — kept in sync with reg_plate
        registration: formData.reg_plate.trim() || null,
        make: formData.make.trim() || null,
        model: formData.model.trim() || null,
        manufacture_year: formData.manufacture_year ? parseInt(formData.manufacture_year, 10) : null,
        payload_kg: payloadKg,
        assigned_driver_id: assignedDriverId || null,
      };
      logRuntimeProof({
        flow: 'Add Vehicle',
        authUid: user?.id ?? null,
        membershipId: user?.membershipId ?? null,
        companyId,
        payload: insertPayload,
        table: 'vehicles',
        rlsPolicy: 'vehicles_insert_operator',
      });
      const { error: createError } = await supabase.from('vehicles').insert([insertPayload]);
      if (createError) {
        console.error('[XDrive Vehicles] insert failed', {
          authUid: user?.id ?? null,
          resolvedCompanyId: companyId,
          userRole: user?.role ?? null,
          payloadCompanyId: insertPayload.company_id,
          payloadAssignedDriverId: insertPayload.assigned_driver_id,
          errorCode: createError.code ?? null,
          errorMessage: createError.message,
          errorDetails: createError.details ?? null,
        });
        setError(createError.message ?? 'Failed to create vehicle.');
        return;
      }
      setShowModal(false);
      setFormData({ type: 'van_large', reg_plate: '', make: '', model: '', manufacture_year: '', payload_kg: '', has_tail_lift: false, assigned_driver_id: '' });
      setError('');
      loadVehicles();
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = useCallback((vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setEditData({
      type: vehicle.type,
      reg_plate: vehicle.reg_plate ?? '',
      make: vehicle.make ?? '',
      model: vehicle.model ?? '',
      manufacture_year: vehicle.manufacture_year != null ? String(vehicle.manufacture_year) : '',
      payload_kg: vehicle.payload_kg != null ? String(vehicle.payload_kg) : '',
      has_tail_lift: vehicle.has_tail_lift ?? false,
      assigned_driver_id: vehicle.assigned_driver_id ?? '',
    });
    setEditError('');
  },[]);
  useEffect(()=>{if((user?.workspaceRole??resolveWorkspaceRole(user))!=='company_admin'||!companyResolved||!companyId||loading)return;const edit=new URLSearchParams(window.location.search).get('edit');if(!edit||handledEdit.current===companyId+':'+edit)return;handledEdit.current=companyId+':'+edit;const vehicle=vehicles.find(v=>v.id===edit&&v.company_id===companyId);if(vehicle)openEditModal(vehicle);},[user,companyResolved,companyId,loading,vehicles,openEditModal]);

  const handleUpdate = async () => {
    if (!editingVehicle || !companyId || !isSupabaseConfigured) return;
    setSaving(true);
    const updatePayload: Record<string, string | number | boolean | null> = {
      type: editData.type,
      vehicle_type: editData.type,
      reg_plate: editData.reg_plate.trim() || null,
      // legacy alias used by some production DB builds — kept in sync with reg_plate
      registration: editData.reg_plate.trim() || null,
      make: editData.make.trim() || null,
      model: editData.model.trim() || null,
      manufacture_year: editData.manufacture_year ? parseInt(editData.manufacture_year, 10) : null,
      payload_kg: editData.payload_kg ? parseFloat(editData.payload_kg) : null,
      has_tail_lift: editData.has_tail_lift,
      assigned_driver_id: isDriverWorkspace ? null : editData.assigned_driver_id || null,
    };
    const { error } = await supabase
      .from('vehicles')
      .update(updatePayload)
      .eq('id', editingVehicle.id)
      .eq('company_id', companyId);
    setSaving(false);
    if (error) { setEditError(error.message ?? 'Failed to update vehicle.'); return; }
    setEditingVehicle(null);
    loadVehicles();
  };

  const handleDelete = async (vehicleId: string) => {
    if (!companyId || !isSupabaseConfigured) return;
    const { accessToken, error: accessTokenError } = await getAccessToken();
    if (accessTokenError || !accessToken) {
      window.alert(accessTokenError ?? 'Session expired. Please sign in again.');
      return;
    }

    const response = await fetch(`/api/admin/vehicles/${encodeURIComponent(vehicleId)}?companyId=${encodeURIComponent(companyId)}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      window.alert(payload.error ?? 'Vehicle could not be deleted.');
      return;
    }
    setShowDeleteConfirm(null);
    await loadVehicles();
  };

  const handleAdvertisingChange = async (vehicleId: string, nextState: AdvertisingState) => {
    if (!isSupabaseConfigured) return;
    setAdvertisingUpdating((prev) => ({ ...prev, [vehicleId]: true }));
    setAdvertisingFeedback((prev) => {
      const next = { ...prev };
      delete next[vehicleId];
      return next;
    });
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setAdvertisingFeedback((prev) => ({ ...prev, [vehicleId]: { tone: 'error', message: 'Authentication required.' } }));
        return;
      }
      const response = await fetch(`/api/admin/vehicles/${vehicleId}/advertising`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify({
          state: nextState,
          reason: `Updated from Vehicles workspace to ${nextState}`,
          metadata: { source: 'admin_vehicles_page', requested_state: nextState },
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; newState?: AdvertisingState };
      if (!response.ok) {
        setAdvertisingFeedback((prev) => ({
          ...prev,
          [vehicleId]: { tone: 'error', message: payload.error ?? 'Unable to persist advertising state.' },
        }));
        return;
      }
      const committedState = payload.newState ?? nextState;
      setVehicles((prev) => prev.map((row) => (row.id === vehicleId ? { ...row, advertising_state: committedState } : row)));
      setAdvertisingFeedback((prev) => ({
        ...prev,
        [vehicleId]: { tone: 'success', message: 'Saved' },
      }));
    } finally {
      setAdvertisingUpdating((prev) => ({ ...prev, [vehicleId]: false }));
    }
  };

  const formatDate = (value:string|null|undefined) => {
    if(!value)return '—';
    const parsed=new Date(value);
    return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleDateString();
  };
  const columns:Column<Vehicle>[]=[
    {key:'reg',header:'Reg Plate',cell:v=><strong>{v.reg_plate||'—'}</strong>},
    {key:'type',header:'Type',cell:v=>v.type.replace(/_/g,' ')},
    {key:'make',header:'Make / Model',cell:v=>[v.make,v.model].filter(Boolean).join(' ')||'—'},
    {key:'year',header:'Year',cell:v=>v.manufacture_year??'—'},
    {key:'payload',header:'Payload (kg)',cell:v=>v.payload_kg??'—'},
    {key:'tail',header:'Tail Lift',cell:v=>v.has_tail_lift?'Yes':'—'},
    ...(!isDriverWorkspace?[{key:'driver',header:'Assigned Driver',cell:(v:Vehicle)=>drivers.find(d=>d.id===v.assigned_driver_id)?.display_name??'—'}]:[]),
    {key:'advertise',header:'Advertise',cell:v=>{
      const currentAdvertisingState=(v.advertising_state??'none') as AdvertisingState;
      const feedback=advertisingFeedback[v.id],updating=Boolean(advertisingUpdating[v.id]);
      return <div className="space-y-1"><NativeSelect aria-label={'Advertising state for '+(v.reg_plate||v.id)} value={currentAdvertisingState} onChange={e=>void handleAdvertisingChange(v.id,e.target.value as AdvertisingState)} disabled={!advertisingStateAvailable||updating}>
        <option value="none">Not advertised</option><option value="exchange">General Exchange</option><option value="partner">Partner Only</option>
      </NativeSelect>{updating&&<p className="text-xs text-muted-foreground">Saving…</p>}{feedback&&<p className={feedback.tone==='error'?'text-xs text-destructive':'text-xs text-muted-foreground'}>{feedback.message}</p>}</div>;
    }},
    {key:'created',header:'Created',cell:v=>formatDate(v.created_at)},
    {key:'actions',header:'Actions',cell:v=><div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={()=>openEditModal(v)}>Edit</Button><Button variant="danger" size="sm" onClick={()=>setShowDeleteConfirm(v.id)}>Delete</Button></div>},
  ];
  const vehicleFields=(data:typeof formData,update:(value:typeof formData)=>void,prefix:string,create:boolean)=><div className="space-y-3">
    {create&&<Field><FieldLabel htmlFor={prefix+'-company'}>Company *</FieldLabel><Input id={prefix+'-company'} value={companies[0]?.name??'Company linked to your account'} disabled readOnly/></Field>}
    <Field><FieldLabel htmlFor={prefix+'-type'}>Vehicle Type *</FieldLabel><NativeSelect id={prefix+'-type'} className="w-full" value={data.type} onChange={e=>update({...data,type:e.target.value as VehicleType})}>{VEHICLE_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g,' ')}</option>)}</NativeSelect></Field>
    <Field><FieldLabel htmlFor={prefix+'-reg'}>Reg Plate</FieldLabel><Input id={prefix+'-reg'} value={data.reg_plate} onChange={e=>update({...data,reg_plate:e.target.value})} placeholder={create?'AB12 CDE':undefined}/></Field>
    <div className="grid gap-3 sm:grid-cols-3">
      <Field><FieldLabel htmlFor={prefix+'-make'}>Make</FieldLabel><Input id={prefix+'-make'} value={data.make} onChange={e=>update({...data,make:e.target.value})} placeholder={create?'Ford':undefined}/></Field>
      <Field><FieldLabel htmlFor={prefix+'-model'}>Model</FieldLabel><Input id={prefix+'-model'} value={data.model} onChange={e=>update({...data,model:e.target.value})} placeholder={create?'Transit':undefined}/></Field>
      <Field><FieldLabel htmlFor={prefix+'-year'}>Year</FieldLabel><Input id={prefix+'-year'} type="number" min="1900" max="2100" value={data.manufacture_year} onChange={e=>update({...data,manufacture_year:e.target.value})} placeholder="2020"/></Field>
    </div>
    <Field><FieldLabel htmlFor={prefix+'-payload'}>Payload (kg)</FieldLabel><Input id={prefix+'-payload'} type="number" value={data.payload_kg} onChange={e=>update({...data,payload_kg:e.target.value})} placeholder={create?'1000':undefined}/></Field>
    {!isDriverWorkspace&&<Field><FieldLabel htmlFor={prefix+'-driver'}>Assign Driver</FieldLabel><NativeSelect id={prefix+'-driver'} className="w-full" value={data.assigned_driver_id} onChange={e=>update({...data,assigned_driver_id:e.target.value})}><option value="">— Unassigned —</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.display_name}</option>)}</NativeSelect></Field>}
    <Field orientation="horizontal"><Switch id={prefix+'-tail'} checked={data.has_tail_lift} onCheckedChange={checked=>update({...data,has_tail_lift:checked})}/><FieldLabel htmlFor={prefix+'-tail'}>Has Tail Lift</FieldLabel></Field>
  </div>;
  return <ProtectedRoute><PageContainer>
    <PageHeader title={isDriverWorkspace?'My Vehicle':'Vehicles'} description={isDriverWorkspace?'Manage your own vehicle details.':'Manage fleet vehicles'} actions={<Button disabled={!companyResolved||!companyId} onClick={()=>{setError('');setShowModal(true)}}>+ Add Vehicle</Button>}/>
    {companyError&&<AlertBanner tone="warning">{companyError}</AlertBanner>}
    {!isSupabaseConfigured&&<AlertBanner tone="warning">Supabase is not configured. Database features are disabled.</AlertBanner>}
    <Panel title="Vehicle directory"><DataTable rows={companyResolved&&companyId&&!loading?vehicles:[]} columns={columns} rowKey={v=>v.id} pageSize={VEHICLES_PER_PAGE} pageIndex={vehiclePage} onPageIndexChange={setVehiclePage} boundaryControls emptyTitle={!companyResolved||loading?'Loading…':!companyId?'Company profile not available.':'No vehicles yet.'} emptyDescription={!companyResolved||loading?'':!companyId?'Vehicles are hidden until company access resolves.':'Add your first vehicle.'}/></Panel>
    <Dialog open={showModal} onOpenChange={open=>{if(!open){setShowModal(false);setError('')}}}><DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add Vehicle</DialogTitle><DialogDescription>Register your fleet vehicle.</DialogDescription></DialogHeader>
      {error&&<AlertBanner tone="danger">{error}</AlertBanner>}
      {vehicleFields(formData,setFormData,'create-vehicle',true)}
      <DialogFooter><Button variant="secondary" onClick={()=>{setShowModal(false);setError('')}}>Cancel</Button><Button variant="positive" onClick={handleCreate} disabled={creating}>{creating?'Adding…':'Add Vehicle'}</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={Boolean(editingVehicle)} onOpenChange={open=>{if(!open)setEditingVehicle(null)}}><DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Edit Vehicle</DialogTitle><DialogDescription>Update vehicle details.</DialogDescription></DialogHeader>
      {editError&&<AlertBanner tone="danger">{editError}</AlertBanner>}
      {vehicleFields(editData,setEditData,'edit-vehicle',false)}
      <DialogFooter><Button variant="secondary" onClick={()=>setEditingVehicle(null)} disabled={saving}>Cancel</Button><Button variant="positive" onClick={handleUpdate} disabled={saving}>{saving?'Saving…':'Save Changes'}</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={Boolean(showDeleteConfirm)} onOpenChange={open=>{if(!open)setShowDeleteConfirm(null)}}><DialogContent className="sm:max-w-sm">
      <DialogHeader><DialogTitle>Delete Vehicle?</DialogTitle><DialogDescription>This action cannot be undone.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="secondary" onClick={()=>setShowDeleteConfirm(null)}>Cancel</Button><Button variant="danger" onClick={()=>{if(showDeleteConfirm)void handleDelete(showDeleteConfirm)}}>Delete</Button></DialogFooter>
    </DialogContent></Dialog>
  </PageContainer></ProtectedRoute>;
}
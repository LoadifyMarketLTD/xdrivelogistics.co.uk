'use client';
import DataTable, {type Column} from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import {Avatar,AvatarFallback} from '../../components/workspace/hercules/original/components/ui/avatar';
import {Button,buttonVariants} from '../../components/workspace/hercules/original/components/ui/button';
import {Input} from '../../components/workspace/hercules/original/components/ui/input';
import {NativeSelect} from '../../components/workspace/hercules/original/components/ui/native-select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '../../components/workspace/hercules/original/components/ui/dialog';
import {Alert,AlertDescription} from '../../components/workspace/hercules/original/components/ui/alert';
import {Users,UserCheck,ShieldAlert} from 'lucide-react';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import {useSearchParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {hasWorkspaceCapability, resolveWorkspaceRole} from '../../../lib/workspaceRole';
import HerculesFleetRegister from '../../components/workspace/hercules/fleet-register';
import {useCompanyWorkspaceData} from '../../components/workspace/useCompanyWorkspaceData';
import ProtectedRoute from '../../components/ProtectedRoute';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { Driver, Company } from '../../../lib/types/database';
import { useAuth } from '../../components/AuthContext';
import { getMissingColumnFromError, selectWithMissingColumnFallback } from '../../../lib/supabaseSchemaCompat';
import { logRuntimeProof } from '../../../lib/runtimeProof';
import { useAdminCompanyContext } from '../_hooks/useAdminCompanyContext';
import { usePasswordSetup } from '../_hooks/usePasswordSetup';
import { getAccessToken } from '../_lib/getAccessToken';

const DRIVER_SELECT_COLUMNS = [
  'id',
  'company_id',
  'user_id',
  'display_name',
  'phone',
  'email',
  'status',
  'app_access',
  'temporary_password_seq',
  'must_change_password',
  'temp_password_generated_at',
  'last_app_login',
  'created_at',
];

export default function DriversPage(){return <Suspense fallback={<p>Loading drivers…</p>}><DriversRoute/></Suspense>}
function DriversRoute(){const {user}=useAuth();const params=useSearchParams();const router=useRouter();const companyAdmin=(user?.workspaceRole??resolveWorkspaceRole(user))==='company_admin';return companyAdmin&&params.get('manage')!=='1'?<ProtectedRoute><CompanyDriversRegister onManage={()=>router.push('/admin/drivers?manage=1')} onAdd={()=>router.push('/admin/drivers?manage=1&action=add')}/></ProtectedRoute>:<DriverManagementPage entryAction={companyAdmin?params.get('action'):null} entryEdit={hasWorkspaceCapability(user?.workspaceRole??resolveWorkspaceRole(user),'drivers.manage')?params.get('edit'):null}/>;}
function CompanyDriversRegister({onManage,onAdd}:{onManage:()=>void;onAdd:()=>void}){const data=useCompanyWorkspaceData();return <HerculesFleetRegister key={data.companyId??'unresolved'} data={data} standalone onManageDrivers={onManage} onAddDriver={onAdd}/>;}
function DriverManagementPage({entryAction,entryEdit}:{entryAction:string|null;entryEdit:string|null}) {
  const handledEntry=useRef('');
  const { user } = useAuth();
  const { companyId, companyResolved, companyError } = useAdminCompanyContext();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [companies, setCompanies] = useState<Pick<Company, 'id' | 'name'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [driverPage, setDriverPage] = useState(0);
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'app-disabled'>('all');
  const DRIVERS_PER_PAGE = 15;
  const [showModal, setShowModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [formData, setFormData] = useState({ display_name: '', phone: '', email: '' });
  const [editData, setEditData] = useState({ display_name: '', phone: '', status: 'active', app_access: true });
  const [error, setError] = useState('');
  const [editError, setEditError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    credentials: createdCredentials,
    setCredentials: setCreatedCredentials,
    copiedTemporaryPassword,
    setCopiedTemporaryPassword,
    passwordSetupState,
    setPasswordSetupState,
    passwordSetupCooldownUntil,
    resetSetupState,
    handleCopyTemporaryPassword,
    handleSendPasswordSetup,
  } = usePasswordSetup({ endpoint: '/api/admin/drivers', companyId, membershipId: user?.membershipId });

  const loadDrivers = async (resolvedCompanyId: string) => {
    setLoading(true);
    if (!isSupabaseConfigured) { setLoading(false); return; }

    let orderByCreatedAt = true;
    const { rows, error: queryError } = await selectWithMissingColumnFallback<Driver>({
      table: 'drivers',
      columns: DRIVER_SELECT_COLUMNS,
      execute: async (activeColumns) => {
        let query = supabase
          .from('drivers')
          .select(activeColumns.join(', '))
          .eq('company_id', resolvedCompanyId);

        if (orderByCreatedAt) {
          query = query.order('created_at', { ascending: false });
        }

        const result = await query;
        return {
          data: (result.data ?? []) as unknown as Driver[],
          error: result.error,
        };
      },
      onError: (error) => {
        const missingColumn = getMissingColumnFromError(error, 'drivers');
        if (missingColumn === 'created_at' && orderByCreatedAt) {
          orderByCreatedAt = false;
          return true;
        }
        return false;
      },
    });

    if (queryError) {
      console.error('Failed to load drivers:', queryError.message);
    } else {
      setDrivers(rows);
    }
    setLoading(false);
  };

  const loadCompanies = async (resolvedCompanyId: string) => {
    if (!isSupabaseConfigured) return;

    const { rows, error: queryError } = await selectWithMissingColumnFallback<Record<string, unknown>>({
      table: 'companies',
      columns: ['id', 'name'],
      execute: async (activeColumns) => {
        const companiesRes = await supabase
          .from('companies')
          .select(activeColumns.join(', '))
          .eq('id', resolvedCompanyId)
          .order('name');
        return {
          data: ((companiesRes.data ?? []) as unknown) as Array<Record<string, unknown>>,
          error: companiesRes.error,
        };
      },
    });

    if (queryError) {
      console.error('Failed to load companies:', queryError.message);
      return;
    }

    const normalizedCompanies = rows
      .map((row) => {
        const id = row.id as string | undefined;
        if (!id) return null;
        const name = (row.name as string | null | undefined)?.trim();
        return { id, name: name && name.length > 0 ? name : `Company ${id.slice(0, 8)}` };
      })
      .filter((company): company is Pick<Company, 'id' | 'name'> => Boolean(company));

    setCompanies(normalizedCompanies);
  };

  useEffect(() => {
    if (!companyResolved) return;
    if (!companyId) {
      setDrivers([]);
      setCompanies([]);
      setLoading(false);
      return;
    }
    void Promise.all([loadDrivers(companyId), loadCompanies(companyId)]);
  }, [companyResolved, companyId]);

  useEffect(() => {
    setDriverPage(0);
  }, [activeTab]);

  const handleCreate = async () => {
    if (!formData.display_name.trim()) { setError('Driver name is required'); return; }
    if (!formData.email.trim()) { setError('Driver email is required'); return; }
    if (!companyId) { setError('Company profile is required'); return; }
    if (!isSupabaseConfigured) { setError('Supabase is not configured'); return; }
    setCreating(true);
    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setError(accessTokenError ?? 'Session expired. Please sign in again.');
        return;
      }

      const requestPayload = {
        companyId,
        membershipId: user?.membershipId ?? null,
        displayName: formData.display_name,
        email: formData.email,
        phone: formData.phone || null,
      };
      logRuntimeProof({
        flow: 'Add Driver',
        authUid: user?.id ?? null,
        membershipId: user?.membershipId ?? null,
        companyId,
        payload: requestPayload,
        table: 'drivers',
        rlsPolicy: 'drivers_insert_operator',
      });

      const response = await fetch('/api/admin/drivers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + accessToken,
        },
        body: JSON.stringify(requestPayload),
      });

      const payload = await response.json().catch(() => ({} as {
        error?: string;
        onboardingOutcome?: 'invite_sent' | 'password_setup_required' | 'temporary_password_created';
        temporaryPassword?: string | null;
        inviteFallbackReason?: string | null;
      }));
      if (!response.ok) {
        setError(
          response.status === 401
            ? (payload.error || 'Authentication failed. Please sign out and sign in again.')
            : response.status === 403
            ? (payload.error || 'You do not have permission to create drivers.')
            : (payload.error || 'Failed to create driver account.')
        );
        return;
      }

      setCreatedCredentials({
        displayName: formData.display_name.trim(),
        email: formData.email.trim().toLowerCase(),
        onboardingOutcome: payload.onboardingOutcome ?? 'invite_sent',
        temporaryPassword: payload.temporaryPassword ?? null,
        inviteFallbackReason: payload.inviteFallbackReason ?? null,
      });
      setCopiedTemporaryPassword(false);
      setPasswordSetupState({ status: 'idle', message: '' });
      setFormData({ display_name: '', phone: '', email: '' });
      setError('');
      await loadDrivers(companyId);
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = useCallback((driver: Driver) => {
    setEditingDriver(driver);
    setEditData({
      display_name: driver.display_name,
      phone: driver.phone ?? '',
      status: driver.status,
      app_access: driver.app_access ?? false,
    });
    setEditError('');
  },[]);
  useEffect(()=>{if(!companyResolved||!companyId||loading)return;const intent=companyId+':'+(entryAction??'')+':'+(entryEdit??'');if(handledEntry.current===intent)return;handledEntry.current=intent;if(entryAction==='add'){setError('');setShowModal(true);}else if(entryEdit){const driver=drivers.find(d=>d.id===entryEdit&&d.company_id===companyId);if(driver)openEditModal(driver);}},[companyResolved,companyId,loading,entryAction,entryEdit,drivers,openEditModal]);

  const handleUpdate = async () => {
    if (!editingDriver || !companyId || !isSupabaseConfigured) return;
    if (!editData.display_name.trim()) { setEditError('Name is required'); return; }
    setSaving(true);
    const { error } = await supabase
      .from('drivers')
      .update({
        display_name: editData.display_name.trim(),
        phone: editData.phone.trim() || null,
        status: editData.status,
        app_access: editData.app_access,
      })
      .eq('id', editingDriver.id)
      .eq('company_id', companyId);
    setSaving(false);
    if (error) { setEditError(error.message); return; }
    setEditingDriver(null);
    await loadDrivers(companyId);
  };

  const handleToggleStatus = async (driver: Driver) => {
    if (!companyId || !isSupabaseConfigured) return;
    const newStatus = driver.status === 'active' ? 'inactive' : 'active';
    setStatusError('');
    const { data: updated, error: updateError } = await supabase
      .from('drivers')
      .update({ status: newStatus })
      .eq('id', driver.id)
      .eq('company_id', companyId)
      .select('status')
      .maybeSingle();
    if (updateError || updated?.status !== newStatus) {
      setStatusError(updateError?.message ?? (updated && newStatus === 'active'
        ? 'Driver activation is blocked. Check the driver’s identity and onboarding in Fleet Drivers.'
        : 'The requested driver status was not saved.'));
    }
    await loadDrivers(companyId);
  };

  const handleSuspendDriver = async (driver: Driver) => {
    if (!companyId || !isSupabaseConfigured) return;
    setStatusError('');
    const { data: updated, error: updateError } = await supabase
      .from('drivers')
      .update({ status: 'suspended', app_access: false })
      .eq('id', driver.id)
      .eq('company_id', companyId)
      .select('status, app_access')
      .maybeSingle();
    if (updateError || updated?.status !== 'suspended' || updated.app_access !== false) {
      setStatusError(updateError?.message ?? 'The requested suspension was not saved. Check the current driver status in Fleet Drivers.');
    }
    await loadDrivers(companyId);
  };

  const handleRemoveDriver = async (driver: Driver) => {
    if (!companyId || !isSupabaseConfigured) return;
    const confirmed = window.confirm(
      `Remove driver "${driver.display_name}"?

This permanently removes only an inactive Driver with no protected operational dependencies.`
    );
    if (!confirmed) return;

    const { accessToken, error: accessTokenError } = await getAccessToken();
    if (accessTokenError || !accessToken) {
      window.alert(accessTokenError ?? 'Session expired. Please sign in again.');
      return;
    }

    const response = await fetch(`/api/admin/drivers/${encodeURIComponent(driver.id)}?companyId=${encodeURIComponent(companyId)}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      window.alert(payload.error ?? 'Driver could not be removed.');
      return;
    }
    await loadDrivers(companyId);
  };

  const closeModal = () => {
    setShowModal(false);
    setError('');
    resetSetupState();
  };

  const formatDate = (value: string | null | undefined) => {
    if (!value) return '—';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString();
  };

  const activeDriverCount = drivers.filter((driver) => driver.status === 'active').length;
  const inactiveDriverCount = drivers.filter((driver) => driver.status !== 'active').length;
  const appDisabledCount = drivers.filter((driver) => !driver.app_access).length;
  const filteredDrivers = drivers.filter((driver) => {
    if (activeTab === 'active') return driver.status === 'active';
    if (activeTab === 'app-disabled') return !driver.app_access;
    return true;
  });
  const canManage = hasWorkspaceCapability(user?.workspaceRole ?? resolveWorkspaceRole(user), 'drivers.manage');
  const available=companyResolved&&!loading&&!!companyId&&isSupabaseConfigured&&!companyError;
  const columns:Column<Driver>[]=[
    {key:'driver',header:'Driver',sortValue:d=>d.display_name,cell:d=><div className="flex items-center gap-3"><Avatar className="size-8"><AvatarFallback className="bg-accent text-sm font-semibold text-accent-foreground">{d.display_name.split(' ').map(n=>n[0]).join('').slice(0,2)}</AvatarFallback></Avatar><div className="min-w-0"><span className="font-medium">{d.display_name}</span><p className="text-xs text-muted-foreground">{d.email||'Not recorded'} · {d.phone||'No phone'}</p></div></div>},
    {key:'status',header:'Status',sortValue:d=>d.status,cell:d=><StatusBadge tone={d.status==='active'?'success':d.status==='suspended'?'warning':'danger'}>{d.status}</StatusBadge>},
    {key:'access',header:'App access',cell:d=><StatusBadge tone={d.app_access?'success':'neutral'}>{d.app_access?'Enabled':'Disabled'}</StatusBadge>},
    {key:'created',header:'Created',sortValue:d=>d.created_at||'',className:'max-md:hidden',cell:d=>formatDate(d.created_at)},
    {key:'actions',header:'Actions',cell:d=><div className="flex flex-wrap items-center gap-1">
      {hasWorkspaceCapability(user?.workspaceRole ?? resolveWorkspaceRole(user),'documents.company.manage')&&<Link href={'/admin/documents?type=driver&subject='+encodeURIComponent(d.id)} className={buttonVariants({variant:'secondary',size:'sm'})}>Documents</Link>}
      {canManage&&<><Button size="sm" variant="secondary" onClick={()=>openEditModal(d)}>Edit</Button>
      <Button size="sm" variant={d.status==='active'?'danger':'positive'} onClick={()=>void handleToggleStatus(d)}>{d.status==='active'?'Deactivate':'Activate'}</Button>
      {d.status!=='suspended'&&<Button size="sm" variant="secondary" onClick={()=>void handleSuspendDriver(d)}>Suspend</Button>}
      <Button size="sm" variant="danger" onClick={()=>void handleRemoveDriver(d)}>Remove</Button></>}
    </div>}
  ];
  return <ProtectedRoute><div className="hercules-original-surface" data-hercules-driver-management><PageContainer>
    <PageHeader eyebrow="Resources" title="Drivers" description={'Driver accounts and operational access for '+(companies[0]?.name??'current account company')+'.'} actions={canManage?<Button disabled={!companyResolved||!companyId} onClick={()=>{setCreatedCredentials(null);setCopiedTemporaryPassword(false);setPasswordSetupState({status:'idle',message:''});setError('');setShowModal(true);}}>+ Add Driver</Button>:null}/>
    {statusError&&<Alert variant="destructive"><AlertDescription>{statusError}</AlertDescription></Alert>}
    {companyError&&<Alert><AlertDescription>{companyError}</AlertDescription></Alert>}
    {!isSupabaseConfigured&&<Alert><AlertDescription>Supabase is not configured. Database features are disabled.</AlertDescription></Alert>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Total drivers" value={available?String(drivers.length):null} icon={Users}/>
      <KpiCard label="Active drivers" value={available?String(activeDriverCount):null} icon={UserCheck} tone="success"/>
      <KpiCard label="App access disabled" value={available?String(appDisabledCount):null} icon={ShieldAlert} tone="warning"/>
      <KpiCard label="Suspended / inactive" value={available?String(inactiveDriverCount):null} icon={ShieldAlert} tone="danger"/>
    </div>
    <Panel>
      <div className="flex flex-wrap items-center gap-1 border-b p-3" role="group" aria-label="Driver status filters">
        {([{key:'all',label:'All Drivers',count:drivers.length},{key:'active',label:'Active',count:activeDriverCount},{key:'app-disabled',label:'App Disabled',count:appDisabledCount}] as const).map(tab=><Button key={tab.key} size="sm" variant={activeTab===tab.key?'default':'secondary'} aria-pressed={activeTab===tab.key} onClick={()=>setActiveTab(tab.key)}>{tab.label}{available?' ('+tab.count+')':''}</Button>)}
      </div>
      {!companyResolved||loading?<p role="status" className="p-6 text-muted-foreground">Loading...</p>:!companyId?<p role="status" className="p-6 text-muted-foreground">Company profile not available. Drivers are hidden until company access resolves.</p>:available?<DataTable rows={filteredDrivers} columns={columns} rowKey={d=>d.id} pageSize={DRIVERS_PER_PAGE} pageIndex={driverPage} onPageIndexChange={setDriverPage} boundaryControls emptyTitle={drivers.length===0?'No drivers yet. Add your first driver.':'No drivers match this tab filter.'}/>:<p role="status" className="p-6 text-muted-foreground">Driver records unavailable.</p>}
    </Panel>

    <Dialog open={showModal} onOpenChange={open=>{if(!open&&!creating)closeModal()}}>
      <DialogContent showCloseButton={!creating} className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Add Driver</DialogTitle><DialogDescription>Onboard an authorised driver for the active company.</DialogDescription></DialogHeader>
        {createdCredentials?<div className="space-y-3">
          <Alert><AlertDescription>{createdCredentials.onboardingOutcome==='invite_sent'?'Driver invited successfully. A password setup email was sent.':createdCredentials.onboardingOutcome==='temporary_password_created'?'Driver created with a temporary password because invite delivery failed.':'Driver account linked without sending a fresh invite.'}</AlertDescription></Alert>
          <dl className="grid gap-2 text-sm"><div><dt className="text-muted-foreground">Driver</dt><dd>{createdCredentials.displayName}</dd></div><div><dt className="text-muted-foreground">Email</dt><dd>{createdCredentials.email}</dd></div>{createdCredentials.temporaryPassword&&<div><dt className="text-muted-foreground">Temporary password</dt><dd className="break-all font-mono">{createdCredentials.temporaryPassword}</dd></div>}</dl>
          <Alert><AlertDescription><strong>Next action:</strong> {createdCredentials.onboardingOutcome==='temporary_password_created'?'Copy the temporary password now, share it securely with the driver, and require an immediate password change on first sign-in.':'Ask the driver to open their password setup email. If they need a fresh message, use the password setup action below.'}</AlertDescription></Alert>
          {createdCredentials.inviteFallbackReason&&<Alert><AlertDescription>{createdCredentials.inviteFallbackReason}</AlertDescription></Alert>}
          {passwordSetupState.message&&<Alert variant={passwordSetupState.status==='error'?'destructive':'default'}><AlertDescription>{passwordSetupState.message}</AlertDescription></Alert>}
          {copiedTemporaryPassword&&<p role="status">Temporary password copied.</p>}
          <DialogFooter className="flex-wrap">{createdCredentials.temporaryPassword&&<Button variant="secondary" onClick={handleCopyTemporaryPassword}>Copy temporary password</Button>}<Button disabled={passwordSetupState.status==='sending'||Date.now()<passwordSetupCooldownUntil} onClick={handleSendPasswordSetup}>{passwordSetupState.status==='sending'?'Sending...':Date.now()<passwordSetupCooldownUntil?'Retry in '+Math.ceil((passwordSetupCooldownUntil-Date.now())/1000)+'s':'Send password setup email'}</Button><Button variant="positive" onClick={closeModal}>Done</Button></DialogFooter>
        </div>:<>
          {error&&<Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="grid gap-3 text-sm">
            <label className="grid gap-1">Full Name *<Input value={formData.display_name} onChange={e=>setFormData({...formData,display_name:e.target.value})} placeholder="John Smith"/></label>
            <label className="grid gap-1">Company<Input value={companies[0]?.name??'Company linked to your account'} disabled readOnly/></label>
            <label className="grid gap-1">Email *<Input type="email" value={formData.email} onChange={e=>setFormData({...formData,email:e.target.value})} placeholder="driver@email.com"/></label>
            <label className="grid gap-1">Phone<Input value={formData.phone} onChange={e=>setFormData({...formData,phone:e.target.value})} placeholder="07123456789"/></label>
          </div>
          <DialogFooter><Button variant="secondary" disabled={creating} onClick={closeModal}>Cancel</Button><Button variant="positive" disabled={creating} onClick={handleCreate}>{creating?'Creating...':'Add Driver'}</Button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(editingDriver)} onOpenChange={open=>{if(!open&&!saving)setEditingDriver(null)}}>
      <DialogContent showCloseButton={!saving} className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Edit Driver</DialogTitle><DialogDescription>Update authorised driver details and app access.</DialogDescription></DialogHeader>
        {editError&&<Alert variant="destructive"><AlertDescription>{editError}</AlertDescription></Alert>}
        <div className="grid gap-3 text-sm">
          <label className="grid gap-1">Full Name *<Input value={editData.display_name} onChange={e=>setEditData({...editData,display_name:e.target.value})}/></label>
          <label className="grid gap-1">Phone<Input value={editData.phone} onChange={e=>setEditData({...editData,phone:e.target.value})}/></label>
          <label className="grid gap-1">Status<NativeSelect value={editData.status} onChange={e=>setEditData({...editData,status:e.target.value})}><option value="active">Active</option><option value="inactive">Inactive</option></NativeSelect></label>
          <label className="flex items-center gap-2"><input type="checkbox" id="app_access" checked={editData.app_access} onChange={e=>setEditData({...editData,app_access:e.target.checked})}/>App Access (driver can log in to driver portal)</label>
        </div>
        <DialogFooter><Button variant="secondary" disabled={saving} onClick={()=>setEditingDriver(null)}>Cancel</Button><Button variant="positive" disabled={saving} onClick={handleUpdate}>{saving?'Saving...':'Save Changes'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </PageContainer></div></ProtectedRoute>;
}
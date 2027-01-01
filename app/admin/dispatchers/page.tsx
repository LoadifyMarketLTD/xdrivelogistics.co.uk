'use client';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Field, FieldLabel } from '../../components/workspace/hercules/original/components/ui/field';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/workspace/hercules/original/components/ui/dialog';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { useEffect, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import type { CompanyMembership } from '../../../lib/types/database';
import { getMissingColumnFromError, selectWithMissingColumnFallback } from '../../../lib/supabaseSchemaCompat';
import { useAdminCompanyContext } from '../_hooks/useAdminCompanyContext';
import { usePasswordSetup } from '../_hooks/usePasswordSetup';
import { getAccessToken } from '../_lib/getAccessToken';
import { AlertBanner, StatusBadge } from '../../components/workspace/WorkspaceUI';

type DispatcherMembership = Pick<
  CompanyMembership,
  'id' | 'company_id' | 'user_id' | 'invited_email' | 'role_in_company' | 'status' | 'created_at'
>;

const DISPATCHER_SELECT_COLUMNS = ['id', 'company_id', 'user_id', 'invited_email', 'role_in_company', 'status', 'created_at'];

export default function DispatchersPage() {
  const { user } = useAuth();
  const { companyId, companyResolved, companyError } = useAdminCompanyContext();
  const canManageDispatchers = user?.membershipRole === 'owner' || user?.membershipRole === 'admin';
  const [companyName, setCompanyName] = useState('Company linked to your account');
  const [dispatchers, setDispatchers] = useState<DispatcherMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ display_name: '', phone: '', email: '' });
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const DISPATCHERS_PER_PAGE = 12;
  const [dispatcherPage, setDispatcherPage] = useState(0);

  const {
    credentials: createdDispatcher,
    setCredentials: setCreatedDispatcher,
    copiedTemporaryPassword,
    setCopiedTemporaryPassword,
    passwordSetupState,
    setPasswordSetupState,
    passwordSetupCooldownUntil,
    resetSetupState,
    handleCopyTemporaryPassword,
    handleSendPasswordSetup,
  } = usePasswordSetup({ endpoint: '/api/admin/dispatchers', companyId, membershipId: user?.membershipId });

  const loadDispatchers = async (resolvedCompanyId: string) => {
    setLoading(true);
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let orderByCreatedAt = true;
    const { rows, error: queryError } = await selectWithMissingColumnFallback<DispatcherMembership>({
      table: 'company_memberships',
      columns: DISPATCHER_SELECT_COLUMNS,
      execute: async (activeColumns) => {
        let query = supabase
          .from('company_memberships')
          .select(activeColumns.join(', '))
          .eq('company_id', resolvedCompanyId)
          .eq('role_in_company', 'dispatcher');

        if (orderByCreatedAt) {
          query = query.order('created_at', { ascending: false });
        }

        const result = await query;
        return {
          data: (result.data ?? []) as unknown as DispatcherMembership[],
          error: result.error,
        };
      },
      onError: (queryErr) => {
        const missingColumn = getMissingColumnFromError(queryErr, 'company_memberships');
        if (missingColumn === 'created_at' && orderByCreatedAt) {
          orderByCreatedAt = false;
          return true;
        }
        return false;
      },
    });

    if (queryError) {
      console.error('Failed to load dispatchers:', queryError.message);
      setDispatchers([]);
    } else {
      setDispatchers(rows);
    }

    setLoading(false);
  };

  const loadCompanyName = async (resolvedCompanyId: string) => {
    if (!isSupabaseConfigured) return;

    const { rows, error: queryError } = await selectWithMissingColumnFallback<Record<string, unknown>>({
      table: 'companies',
      columns: ['id', 'name'],
      execute: async (activeColumns) => {
        const result = await supabase
          .from('companies')
          .select(activeColumns.join(', '))
          .eq('id', resolvedCompanyId)
          .limit(1);

        return {
          data: ((result.data ?? []) as unknown) as Record<string, unknown>[],
          error: result.error,
        };
      },
    });

    if (queryError) {
      console.error('Failed to load company:', queryError.message);
      return;
    }

    const name = rows[0]?.name;
    if (typeof name === 'string' && name.trim()) {
      setCompanyName(name.trim());
    }
  };

  useEffect(() => {
    if (!companyResolved) return;
    if (!companyId) {
      setDispatchers([]);
      setLoading(false);
      return;
    }

    void Promise.all([loadDispatchers(companyId), loadCompanyName(companyId)]);
  }, [companyResolved, companyId]);

  const handleCreate = async () => {
    if (!formData.display_name.trim()) {
      setError('Dispatcher name is required');
      return;
    }
    if (!formData.email.trim()) {
      setError('Dispatcher email is required');
      return;
    }
    if (!companyId) {
      setError('Company profile is required');
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Supabase is not configured');
      return;
    }

    setCreating(true);
    try {
      const { accessToken, error: accessTokenError } = await getAccessToken();
      if (accessTokenError || !accessToken) {
        setError(accessTokenError ?? 'Session expired. Please sign in again.');
        return;
      }

      const response = await fetch('/api/admin/dispatchers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + accessToken,
        },
        body: JSON.stringify({
          companyId,
          membershipId: user?.membershipId ?? null,
          displayName: formData.display_name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || null,
        }),
      });

      const payload = await response.json().catch(() => ({} as {
        error?: string;
        onboardingOutcome?: 'invite_sent' | 'password_setup_required' | 'temporary_password_created';
        temporaryPassword?: string | null;
        inviteFallbackReason?: string | null;
      }));

      if (!response.ok) {
        setError(payload.error || 'Failed to create dispatcher account.');
        return;
      }

      setCreatedDispatcher({
        displayName: formData.display_name.trim(),
        email: formData.email.trim().toLowerCase(),
        temporaryPassword: payload.temporaryPassword ?? null,
        inviteFallbackReason: payload.inviteFallbackReason ?? null,
        onboardingOutcome: payload.onboardingOutcome ?? 'invite_sent',
      });
      setCopiedTemporaryPassword(false);
      setPasswordSetupState({ status: 'idle', message: '' });
      setFormData({ display_name: '', phone: '', email: '' });
      setError('');
      await loadDispatchers(companyId);
    } finally {
      setCreating(false);
    }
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

  useEffect(() => {
    setDispatcherPage(0);
  }, [dispatchers.length]);

  const columns: Column<DispatcherMembership>[] = [
    {key:'email',header:'Email',cell:row=><strong>{row.invited_email??'-'}</strong>},
    {key:'role',header:'Role',cell:()=> 'Dispatcher'},
    {key:'status',header:'Status',cell:row=><StatusBadge value={row.status}/>},
    {key:'linked',header:'Linked User',cell:row=>row.user_id?'Linked':'Pending link'},
    {key:'created',header:'Created',cell:row=>formatDate(row.created_at)},
  ];
  return <ProtectedRoute><PageContainer>
    <PageHeader title="Dispatchers" description="Invite and recover dispatcher access for your company team"
      actions={<Button disabled={!companyResolved||!companyId||!canManageDispatchers} onClick={()=>{setCreatedDispatcher(null);setCopiedTemporaryPassword(false);setPasswordSetupState({status:'idle',message:''});setError('');setShowModal(true)}}>+ Add Dispatcher</Button>}/>
    {companyResolved&&companyId&&!canManageDispatchers&&<AlertBanner tone="info">Only company owners and admins can onboard dispatcher accounts.</AlertBanner>}
    {companyError&&<AlertBanner tone="warning">{companyError}</AlertBanner>}
    {!isSupabaseConfigured&&<AlertBanner tone="warning">Supabase is not configured. Database features are disabled.</AlertBanner>}
    <Panel title="Dispatcher directory"><DataTable rows={companyResolved&&companyId&&!loading?dispatchers:[]} columns={columns} rowKey={row=>row.id} pageSize={DISPATCHERS_PER_PAGE} pageIndex={dispatcherPage} onPageIndexChange={setDispatcherPage} boundaryControls emptyTitle={!companyResolved||loading?'Loading dispatchers…':!companyId?'Company profile not available':'No dispatchers onboarded yet'} emptyDescription={!companyResolved||loading?'':!companyId?'Dispatcher onboarding is hidden until company access resolves.':'Add your first dispatcher.'}/></Panel>
    <Dialog open={showModal} onOpenChange={open=>{if(!open)closeModal()}}><DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add Dispatcher</DialogTitle><DialogDescription>Manage dispatcher invitation and account setup.</DialogDescription></DialogHeader>
      {createdDispatcher?<><div className="space-y-3">
        <AlertBanner tone={createdDispatcher.onboardingOutcome==='invite_sent'?'success':'info'}>{createdDispatcher.onboardingOutcome==='invite_sent'?'Dispatcher invited successfully. A password setup email was sent.':createdDispatcher.onboardingOutcome==='temporary_password_created'?'Dispatcher created with a temporary password because invite delivery failed.':'Dispatcher account linked without sending a fresh invite.'}</AlertBanner>
        <dl className="space-y-1 text-sm"><div><dt className="inline font-semibold">Dispatcher: </dt><dd className="inline">{createdDispatcher.displayName}</dd></div><div><dt className="inline font-semibold">Email: </dt><dd className="inline">{createdDispatcher.email}</dd></div>{createdDispatcher.temporaryPassword&&<div><dt className="inline font-semibold">Temporary password: </dt><dd className="inline break-all">{createdDispatcher.temporaryPassword}</dd></div>}</dl>
        {createdDispatcher.onboardingOutcome==='temporary_password_created'?<AlertBanner tone="warning"><strong>Next action:</strong> copy the temporary password now, share it securely with the dispatcher, and require an immediate password change on first sign-in.</AlertBanner>:<AlertBanner tone="info"><strong>Next action:</strong> ask the dispatcher to open their password setup email. If they need a fresh message, use the password setup action below.</AlertBanner>}
        {createdDispatcher.inviteFallbackReason&&<AlertBanner tone="warning">{createdDispatcher.inviteFallbackReason}</AlertBanner>}
        {passwordSetupState.message&&<AlertBanner tone={passwordSetupState.status==='error'?'danger':'success'}>{passwordSetupState.message}</AlertBanner>}
        {copiedTemporaryPassword&&<AlertBanner tone="success">Temporary password copied.</AlertBanner>}
      </div><DialogFooter className="flex-wrap">
        {createdDispatcher.temporaryPassword&&<Button variant="secondary" onClick={handleCopyTemporaryPassword}>Copy temporary password</Button>}
        <Button onClick={handleSendPasswordSetup} disabled={passwordSetupState.status==='sending'||Date.now()<passwordSetupCooldownUntil}>{passwordSetupState.status==='sending'?'Sending…':Date.now()<passwordSetupCooldownUntil?'Retry in '+Math.ceil((passwordSetupCooldownUntil-Date.now())/1000)+'s':'Send password setup email'}</Button><Button variant="positive" onClick={closeModal}>Done</Button>
      </DialogFooter></>:<>
        {error&&<AlertBanner tone="danger">{error}</AlertBanner>}
        <Field><FieldLabel htmlFor="dispatcher-name">Full Name *</FieldLabel><Input id="dispatcher-name" value={formData.display_name} onChange={event=>setFormData({...formData,display_name:event.target.value})} placeholder="Alex Dispatcher"/></Field>
        <Field><FieldLabel htmlFor="dispatcher-company">Company</FieldLabel><Input id="dispatcher-company" value={companyName} disabled readOnly/></Field>
        <Field><FieldLabel htmlFor="dispatcher-email">Email *</FieldLabel><Input id="dispatcher-email" type="email" value={formData.email} onChange={event=>setFormData({...formData,email:event.target.value})} placeholder="dispatcher@email.com"/></Field>
        <Field><FieldLabel htmlFor="dispatcher-phone">Phone</FieldLabel><Input id="dispatcher-phone" value={formData.phone} onChange={event=>setFormData({...formData,phone:event.target.value})} placeholder="07123456789"/></Field>
        <DialogFooter><Button variant="secondary" onClick={closeModal} disabled={creating}>Cancel</Button><Button variant="positive" onClick={handleCreate} disabled={creating}>{creating?'Creating…':'Add Dispatcher'}</Button></DialogFooter>
      </>}
    </DialogContent></Dialog>
  </PageContainer></ProtectedRoute>;
}
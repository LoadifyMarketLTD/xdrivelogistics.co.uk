'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { useCompanyWorkspaceData } from './useCompanyWorkspaceData';
import { Users, Mail, ShieldCheck } from 'lucide-react';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import KpiCard from './hercules/original/components/kpi-card';
import DataTable, { type Column } from './hercules/original/components/data-table';
import StatusBadge from './hercules/original/components/status-badge';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';
import { Alert } from './hercules/original/components/ui/alert';
import { formatNumber } from './hercules/original/lib/format';
import './hercules/original/hercules-source-scoped.css';

type TeamMember = {
  id: string;
  userId: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: 'owner' | 'admin' | 'dispatcher' | 'viewer';
  departmentId: string | null;
  departmentName: string | null;
  membershipStatus: 'invited' | 'active' | 'disabled';
  profileStatus: string | null;
  createdAt: string;
  isCurrentUser: boolean;
};

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

type DepartmentRow = { id: string; name: string; description: string | null };

const ROLE_OPTIONS: Array<TeamMember['role']> = ['owner', 'admin', 'dispatcher', 'viewer'];

export default function CustomerTeamPage() {
  const workspace = useCompanyWorkspaceData();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [canManageTeam, setCanManageTeam] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'dispatcher' | 'viewer'>('viewer');
  const [inviteDepartmentId, setInviteDepartmentId] = useState('');

  const getAuthHeader = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    return accessToken ? ['Bearer', accessToken].join(' ') : null;
  }, []);

  const load = useCallback(async () => {
    if (!workspace.companyId) {
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    const authHeader = await getAuthHeader();
    if (!authHeader) {
      setError('Your session has expired. Please sign in again.');
      setMembers([]);
      setLoading(false);
      return;
    }

    const params = new URLSearchParams({ companyId: workspace.companyId });
    const response = await fetch(`/api/customer/team?${params.toString()}`, {
      headers: { Authorization: authHeader },
    });
    const payload = (await response.json().catch(() => ({}))) as {
      members?: TeamMember[];
      departments?: DepartmentRow[];
      canManageTeam?: boolean;
      error?: string;
    };

    if (!response.ok) {
      setError(payload.error ?? 'Unable to load the company team.');
      setMembers([]);
      setDepartments([]);
      setCanManageTeam(false);
    } else {
      setMembers(Array.isArray(payload.members) ? payload.members : []);
      setDepartments(Array.isArray(payload.departments) ? payload.departments : []);
      setCanManageTeam(Boolean(payload.canManageTeam));
    }

    setLoading(false);
  }, [getAuthHeader, workspace.companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const runTeamAction = async (body: Record<string, unknown>, successMessage: string) => {
    if (!workspace.companyId) return;
    const authHeader = await getAuthHeader();
    if (!authHeader) {
      setError('Your session has expired. Please sign in again.');
      return;
    }

    const response = await fetch('/api/customer/team', {
      method: 'PATCH',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        companyId: workspace.companyId,
        ...body,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? 'Team update failed.');
      return;
    }

    setNotice(successMessage);
    await load();
  };

  const sendInvite = async () => {
    if (!workspace.companyId) return;
    const authHeader = await getAuthHeader();
    if (!authHeader) {
      setError('Your session has expired. Please sign in again.');
      return;
    }
    if (!inviteEmail.trim()) {
      setError('Invite email is required.');
      return;
    }

    setPendingActionId('invite');
    setError('');
    setNotice('');
    const response = await fetch('/api/customer/team', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        companyId: workspace.companyId,
        email: inviteEmail.trim(),
        role: inviteRole,
        workspace: 'customer',
        departmentId: inviteDepartmentId || null,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? 'Unable to send invitation.');
    } else {
      setInviteEmail('');
      setInviteDepartmentId('');
      setNotice('Invitation email sent successfully.');
      await load();
    }
    setPendingActionId(null);
  };

  const activeCount = useMemo(
    () => members.filter((member) => member.membershipStatus === 'active').length,
    [members]
  );
  const invitedCount = useMemo(
    () => members.filter((member) => member.membershipStatus === 'invited').length,
    [members]
  );
  const adminCount = useMemo(
    () => members.filter((member) => ['owner', 'admin'].includes(member.role)).length,
    [members]
  );

  const memberAction=(member:TeamMember,body:{action:"department"|"role"|"reactivate"|"suspend"|"remove";departmentId?:string|null;role?:TeamMember["role"]},success:string)=>{
    setPendingActionId(member.id);
    void runTeamAction({ membershipId: member.id, ...body },success).finally(()=>setPendingActionId(null));
  };
  const columns:Column<TeamMember>[]=[
    {key:'member',header:'Member',cell:member=><strong>{member.fullName?.trim()||member.email||'Company member'}{member.isCurrentUser?' (you)':''}</strong>},
    {key:'email',header:'Email',cell:member=>member.email??'Not recorded'},
    {key:'phone',header:'Phone',cell:member=>member.phone??'Not recorded'},
    {key:'role',header:'Role',cell:member=>member.role.replace(/_/g,' ')},
    {key:'department',header:'Department',cell:member=>canManageTeam?<NativeSelect aria-label="Member department" value={member.departmentId??''} disabled={pendingActionId===member.id} onChange={event=>memberAction(member,{ action: 'department', departmentId: event.target.value||null },'Department updated.')}><NativeSelectOption value="">No department</NativeSelectOption>{departments.map(department=><NativeSelectOption key={department.id} value={department.id}>{department.name}</NativeSelectOption>)}</NativeSelect>:(member.departmentName??'No department')},
    {key:'membership',header:'Membership',cell:member=><StatusBadge tone={member.membershipStatus==='active'?'success':member.membershipStatus==='invited'?'warning':'neutral'}>{member.membershipStatus}</StatusBadge>},
    {key:'profile',header:'Profile',cell:member=><StatusBadge tone={member.profileStatus==='active'?'success':'neutral'}>{member.profileStatus??(member.userId?'profile unavailable':'invited')}</StatusBadge>},
    {key:'joined',header:'Joined',cell:member=>formatDate(member.createdAt),sortValue:member=>member.createdAt},
    {key:'actions',header:'Actions',cell:member=>canManageTeam&&!member.isCurrentUser?<div className="grid min-w-48 gap-2">
      <NativeSelect aria-label="Member role" defaultValue={member.role} onChange={event=>{const nextRole=event.target.value as TeamMember['role'];if(nextRole!==member.role)memberAction(member,{ action: 'role', role: nextRole },'Role updated.');}} disabled={pendingActionId===member.id}>{ROLE_OPTIONS.map(roleOption=><NativeSelectOption key={roleOption} value={roleOption}>{roleOption}</NativeSelectOption>)}</NativeSelect>
      <div className="flex flex-wrap gap-2">{member.membershipStatus==='disabled'?<Button size="sm" variant="secondary" disabled={pendingActionId===member.id} onClick={()=>memberAction(member,{ action: 'reactivate' },'Member reactivated.')}>Reactivate</Button>:<Button size="sm" variant="secondary" disabled={pendingActionId===member.id} onClick={()=>memberAction(member,{ action: 'suspend' },'Member disabled.')}>Disable</Button>}
      <Button size="sm" variant="danger" disabled={pendingActionId===member.id} onClick={()=>{if(!window.confirm('Remove this member from the company team?'))return;memberAction(member,{ action: 'remove' },'Member removed.');}}>Remove</Button></div>
    </div>:<span className="text-xs text-muted-foreground">{canManageTeam?'Self-managed':'Read only'}</span>}
  ];
  const metric=(value:number)=>loading||error?null:formatNumber(value);
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Customer administration" title="Team" description="Manage team invitations, access roles and membership status using server-authorised company-scoped actions."/>
    {workspace.error&&<Alert>{workspace.error}</Alert>}{error&&<Alert variant="destructive">{error}</Alert>}{notice&&<Alert role="status">{notice}</Alert>}
    <div className="grid gap-3 sm:grid-cols-3"><KpiCard label="Active members" value={metric(activeCount)} icon={Users} tone="success"/><KpiCard label="Invited" value={metric(invitedCount)} icon={Mail} tone="warning"/><KpiCard label="Owners / admins" value={metric(adminCount)} icon={ShieldCheck}/></div>
    {canManageTeam&&<Panel title="Invite member" bodyClassName="p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5 text-sm">Email<Input type="email" value={inviteEmail} onChange={event=>setInviteEmail(event.target.value)} placeholder="email@company.com"/></label>
        <label className="grid gap-1.5 text-sm">Role<NativeSelect value={inviteRole} onChange={event=>setInviteRole(event.target.value as 'admin'|'dispatcher'|'viewer')}><NativeSelectOption value="viewer">viewer</NativeSelectOption><NativeSelectOption value="dispatcher">dispatcher</NativeSelectOption><NativeSelectOption value="admin">admin</NativeSelectOption></NativeSelect></label>
        <label className="grid gap-1.5 text-sm">Department<NativeSelect value={inviteDepartmentId} onChange={event=>setInviteDepartmentId(event.target.value)} aria-label="Invite department"><NativeSelectOption value="">No department</NativeSelectOption>{departments.map(department=><NativeSelectOption key={department.id} value={department.id}>{department.name}</NativeSelectOption>)}</NativeSelect></label>
        <Button className="justify-self-start" disabled={pendingActionId==='invite'} onClick={()=>void sendInvite()}>{pendingActionId==='invite'?'Inviting...':'Invite member'}</Button>
      </div>
    </Panel>}
    <Panel title="Company team" description="Only memberships belonging to the active customer company are returned." actions={<Button variant="secondary" disabled={loading} onClick={() => void load()}>{loading ? 'Refreshing...' : 'Refresh'}</Button>}>
      <DataTable rows={members} columns={columns} rowKey={member=>member.id} emptyTitle={loading?'Loading team...':'No team members found'}/>
    </Panel>
  </PageContainer></div>;
}
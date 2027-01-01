'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

type CarrierInvitation = {
  id: string;
  invited_email: string | null;
  carrier_company_id: string | null;
  carrierCompanyName: string | null;
  status: string;
  message: string | null;
  created_at: string;
};

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

export default function BrokerCarrierNetworkPage() {
  const router = useRouter();
  const [invitations, setInvitations] = useState<CarrierInvitation[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState<string | null>(null);
  const [carrierEmail, setCarrierEmail] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const getAuthHeader = async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    return token ? `Bearer ${token}` : null;
  };

  const load = async () => {
    setLoading(true);
    setError('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Session expired.'); setLoading(false); return; }
    const response = await fetch('/api/broker/carrier-invitations', { headers: { Authorization: auth } });
    const payload = await response.json().catch(() => ({})) as { invitations?: CarrierInvitation[]; canManage?: boolean; error?: string };
    if (!response.ok) setError(payload.error ?? 'Failed to load carrier relationships.');
    else {
      setInvitations(payload.invitations ?? []);
      setCanManage(Boolean(payload.canManage));
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const invite = async () => {
    if (!carrierEmail.trim()) { setError('Carrier email is required.'); return; }
    setWorking('invite'); setError(''); setNotice('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Session expired.'); setWorking(null); return; }
    const response = await fetch('/api/broker/carrier-invitations', {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ carrierEmail: carrierEmail.trim(), message: inviteMessage.trim() || undefined }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setError(payload.error ?? 'Invitation failed.'); return; }
    setCarrierEmail(''); setInviteMessage(''); setNotice('Carrier invitation sent.');
    await load();
  };

  const revoke = async (invitationId: string) => {
    if (!window.confirm('Revoke this carrier invitation?')) return;
    setWorking(invitationId); setError(''); setNotice('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Session expired.'); setWorking(null); return; }
    const response = await fetch('/api/broker/carrier-invitations', {
      method: 'DELETE',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitationId }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setError(payload.error ?? 'Revoke failed.'); return; }
    setNotice('Invitation revoked.');
    await load();
  };

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invitations.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      if (!term) return true;
      return `${row.invited_email ?? ''} ${row.carrierCompanyName ?? ''} ${row.carrier_company_id ?? ''}`.toLowerCase().includes(term);
    });
  }, [invitations, search, status]);

  const memberName=(row:CarrierInvitation)=>row.carrierCompanyName??(row.carrier_company_id?'Carrier company':'Invitation pending');
  const selected=rows.find(row=>row.id===expanded);
  const columns:Column<CarrierInvitation>[]=[
    {key:'company',header:'Company',cell:r=><div className="space-y-1"><strong>{r.carrier_company_id?<MemberIdentityLink companyId={r.carrier_company_id}>{memberName(r)}</MemberIdentityLink>:memberName(r)}</strong><div className="text-xs text-muted-foreground">{r.invited_email??'No email'}</div></div>,sortValue:memberName},
    {key:'profile',header:'Member profile',cell:r=>r.carrier_company_id?<MemberIdentityLink companyId={r.carrier_company_id}>Open profile / feedback</MemberIdentityLink>:'Invitation pending'},
    {key:'verified',header:'Verified details',cell:r=>r.carrier_company_id?'Profile available':'Not linked yet'},
    {key:'invited',header:'Invited',cell:r=>when(r.created_at),sortValue:r=>r.created_at},
    {key:'status',header:'Status',cell:r=><StatusBadge tone={r.status==='accepted'?'success':r.status==='pending'?'warning':'neutral'}>{r.status}</StatusBadge>},
    {key:'details',header:'',align:'right',cell:r=><Button size="sm" variant="secondary" aria-expanded={expanded===r.id} onClick={()=>setExpanded(expanded===r.id?null:r.id)}>{expanded===r.id?'Close':'Details'}</Button>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Carrier relationships" title="Carriers" description="Manage broker carrier relationships and invitations; global member discovery remains in Directory." actions={<><Button variant="secondary" onClick={()=>router.push('/broker/carrier-network/directory')}>Search Directory</Button><Button variant="secondary" disabled={loading} onClick={()=>void load()}>{loading?'Refreshing...':'Refresh'}</Button></>}/>
    {error&&<Alert variant="destructive">{error}</Alert>}{notice&&<Alert role="status">{notice}</Alert>}
    {canManage&&<Panel title="Invite Carrier" bodyClassName="grid gap-3 p-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm">Email<Input type="email" value={carrierEmail} onChange={e=>setCarrierEmail(e.target.value)} placeholder="carrier@company.com"/></label><label className="grid gap-1.5 text-sm">Message<Input value={inviteMessage} onChange={e=>setInviteMessage(e.target.value)} placeholder="Optional message"/></label><Button className="justify-self-start" disabled={working==='invite'} onClick={()=>void invite()}>{working==='invite'?'Sending...':'Send invitation'}</Button></Panel>}
    <Panel title="Carrier relationships">
      <TableToolbar search={search} onSearch={setSearch} placeholder="Company, email or ID" value={status} onChange={setStatus} filters={[{value:'all',label:'All'},{value:'pending',label:'Pending'},{value:'accepted',label:'Accepted'},{value:'revoked',label:'Revoked'}]}><Button variant="secondary" onClick={()=>{setSearch('');setStatus('all');}}>Clear</Button></TableToolbar>
      <DataTable rows={rows} columns={columns} rowKey={r=>r.id} emptyTitle={loading?'Loading carriers...':'No matching carrier relationships'} emptyDescription="Adjust the filters, search Directory or invite a carrier company."/>
    </Panel>
    {selected&&<Panel title={memberName(selected)} description={'Carrier #'+(selected.carrier_company_id??selected.id).slice(0,8).toUpperCase()} bodyClassName="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {['Open verified member profile','Open specialist services','Open authorised business documents','Open verified feedback'].map(label=><div key={label} className="rounded-lg border p-3">{selected.carrier_company_id?<MemberIdentityLink companyId={selected.carrier_company_id}>{label}</MemberIdentityLink>:'Available after invitation acceptance.'}</div>)}
        <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Email</p>{selected.invited_email??'Unavailable'}</div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Message</p>{selected.message??'No message supplied'}</div>
      </div>
      <div className="flex flex-wrap gap-2">{selected.carrier_company_id&&<Button variant="secondary" onClick={()=>router.push('/broker/carrier-network/directory')}>Find in Directory</Button>}{selected.invited_email&&<Button variant="secondary" onClick={()=>{window.location.href='mailto:'+selected.invited_email;}}>Email carrier</Button>}{canManage&&selected.status==='pending'&&<Button variant="danger" disabled={working===selected.id} onClick={()=>void revoke(selected.id)}>{working===selected.id?'Revoking...':'Revoke invitation'}</Button>}</div>
    </Panel>}
  </PageContainer></div>;
}
'use client';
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


import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';


type BrokerDispute = {
  id: string;
  job_id: string;
  raised_by_company_id: string;
  status: string;
  description: string | null;
  resolution_note: string | null;
  created_at: string;
};

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

export default function BrokerDisputesPage() {
  const data = useCompanyWorkspaceData();
  const [rows, setRows] = useState<BrokerDispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'all' | 'open' | 'investigating' | 'resolved'>('all');
  const [reference, setReference] = useState('');

  const getAuthHeader = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    return token ? `Bearer ${token}` : null;
  }, []);

  const load = useCallback(async () => {
    if (!data.companyId) { setRows([]); setLoading(false); return; }
    setLoading(true);
    setError('');
    const jobIds = data.jobs.map((job) => job.id);
    let query = supabase
      .from('job_disputes')
      .select('id, job_id, raised_by_company_id, status, description, resolution_note, created_at')
      .order('created_at', { ascending: false })
      .limit(250);
    query = jobIds.length > 0
      ? query.or(`raised_by_company_id.eq.${data.companyId},job_id.in.(${jobIds.join(',')})`)
      : query.eq('raised_by_company_id', data.companyId);
    const { data: result, error: queryError } = await query;
    if (queryError) { setError(queryError.message); setRows([]); }
    else setRows((result ?? []) as BrokerDispute[]);
    setLoading(false);
  }, [data.companyId, data.jobs]);

  useEffect(() => { void load(); }, [load]);

  const visibleRows = useMemo(() => {
    const needle = reference.trim().toLowerCase();
    return rows.filter((row) => {
      const rowStatus = String(row.status ?? '').toLowerCase();
      if (status === 'open' && rowStatus !== 'open') return false;
      if (status === 'investigating' && rowStatus !== 'investigating') return false;
      if (status === 'resolved' && !['resolved', 'closed'].includes(rowStatus)) return false;
      return !needle || row.job_id.toLowerCase().includes(needle) || row.id.toLowerCase().includes(needle);
    });
  }, [reference, rows, status]);

  const counts = useMemo(() => ({
    all: rows.length,
    open: rows.filter((row) => row.status === 'open').length,
    investigating: rows.filter((row) => row.status === 'investigating').length,
    resolved: rows.filter((row) => ['resolved', 'closed'].includes(row.status)).length,
  }), [rows]);

  const runAction = async (disputeId: string, action: 'resolve' | 'escalate') => {
    setWorking(disputeId); setNotice(''); setError('');
    const auth = await getAuthHeader();
    if (!auth) { setError('Session expired. Please sign in again.'); setWorking(null); return; }
    const response = await fetch(`/api/broker/disputes/${disputeId}`, {
      method: 'PATCH',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, resolution_note: notes[disputeId]?.trim() || undefined }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setWorking(null);
    if (!response.ok) { setError(payload.error ?? 'Action failed.'); return; }
    setNotice(action === 'resolve' ? 'Dispute resolved.' : 'Dispute escalated to investigating.');
    setNotes((current) => { const next = { ...current }; delete next[disputeId]; return next; });
    await load();
  };

  const columns:Column<BrokerDispute>[]=[
    {key:'job',header:'Job',cell:r=>r.job_id.slice(0,8).toUpperCase()},
    {key:'raised',header:'Raised by',cell:r=>r.raised_by_company_id===data.companyId?'Broker company':'Trading partner'},
    {key:'issue',header:'Issue',cell:r=>r.description??'No description recorded'},
    {key:'opened',header:'Opened',cell:r=>when(r.created_at),sortValue:r=>r.created_at},
    {key:'status',header:'Status',cell:r=><StatusBadge tone={['resolved','closed'].includes(r.status)?'success':r.status==='investigating'?'warning':'danger'}>{r.status}</StatusBadge>},
    {key:'note',header:'Resolution note',cell:r=>r.resolution_note??'Pending'},
    {key:'actions',header:'Actions',cell:r=>!['resolved','closed'].includes(r.status)?<div className="grid min-w-48 gap-2"><Textarea aria-label="Resolution note" placeholder="Resolution note (optional)" value={notes[r.id]??''} onChange={e=>setNotes(current=>({...current,[r.id]:e.target.value}))} rows={2}/><div className="flex flex-wrap gap-2"><Button size="sm" variant="positive" disabled={working===r.id} onClick={()=>void runAction(r.id,'resolve')}>{working===r.id?'Saving...':'Resolve'}</Button>{r.status==='open'&&<Button size="sm" variant="secondary" disabled={working===r.id} onClick={()=>void runAction(r.id,'escalate')}>Escalate</Button>}</div></div>:<span>Closed</span>}
  ];
  return <div className="hercules-original-surface"><PageContainer>
    <PageHeader eyebrow="Operations" title="Disputes" description="Customer, carrier and POD disputes linked to broker-managed loads." actions={<Button variant="secondary" disabled={loading} onClick={()=>void load()}>{loading?'Refreshing...':'Refresh'}</Button>}/>
    {data.error&&<Alert>{data.error}</Alert>}{error&&<Alert variant="destructive">{error}</Alert>}{notice&&<Alert role="status">{notice}</Alert>}
    <Panel title="Dispute register">
      <TableToolbar search={reference} onSearch={setReference} placeholder="Job / dispute ID" value={status} onChange={setStatus} filters={[{value:'all',label:'All',count:loading?undefined:counts.all},{value:'open',label:'Open',count:loading?undefined:counts.open},{value:'investigating',label:'Investigating',count:loading?undefined:counts.investigating},{value:'resolved',label:'Resolved',count:loading?undefined:counts.resolved}]}><Button variant="secondary" onClick={()=>{setReference('');setStatus('all');}}>Clear</Button></TableToolbar>
      <DataTable rows={visibleRows} columns={columns} rowKey={row=>row.id} emptyTitle={loading?'Loading disputes...':'No disputes in this view'} emptyDescription="Disputes raised against broker-managed loads appear here."/>
    </Panel>
  </PageContainer></div>;
}
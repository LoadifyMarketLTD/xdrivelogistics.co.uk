'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../components/AuthContext';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
import { supabase } from '../../../lib/supabaseClient';
import DataTable from '../../components/workspace/hercules/original/components/data-table';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { NativeSelect, NativeSelectOption } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';

type Dispute = {
  id: string;
  job_id: string;
  status: string;
  description: string;
  resolution_note?: string | null;
  created_at: string;
  updated_at?: string | null;
  resolved_at?: string | null;
};

const terminalStates = new Set(['completed', 'delivered', 'cancelled', 'failed', 'exception', 'disputed']);
const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

export default function CustomerDisputesPage() {
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const [rows, setRows] = useState<Dispute[]>([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const authHeader = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    return token ? `Bearer ${token}` : null;
  }, []);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    const auth = await authHeader();
    if (!auth) {
      setError('Session expired. Please sign in again.');
      setLoading(false);
      return;
    }
    const response = await fetch('/api/customer/disputes', { headers: { Authorization: auth } });
    const payload = await response.json().catch(() => ({})) as { disputes?: Dispute[]; error?: string };
    if (!response.ok) setError(payload.error ?? 'Disputes could not be loaded.');
    else setRows(payload.disputes ?? []);
    setLoading(false);
  }, [authHeader, user?.id]);

  useEffect(() => { void load(); }, [load]);

  const eligibleJobs = useMemo(() => data.jobs.filter((job) => {
    const state = String(job.current_status ?? job.status ?? '').toLowerCase();
    return terminalStates.has(state);
  }), [data.jobs]);

  const submit = async () => {
    setError('');
    setNotice('');
    if (!selectedJobId || description.trim().length < 10) {
      setError('Choose an eligible job and enter at least 10 characters describing the issue.');
      return;
    }
    const auth = await authHeader();
    if (!auth) {
      setError('Session expired. Please sign in again.');
      return;
    }
    setSaving(true);
    const response = await fetch('/api/customer/disputes', {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: selectedJobId, description: description.trim() }),
    });
    const payload = await response.json().catch(() => ({})) as { error?: string };
    setSaving(false);
    if (!response.ok) {
      setError(payload.error ?? 'The dispute could not be raised.');
      return;
    }
    setSelectedJobId('');
    setDescription('');
    setNotice('Dispute raised and linked to the selected booking.');
    await load();
  };

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader
        title="Feedback & Disputes"
        description="Raise and track booking disputes."
        meta={<span>{rows.length} dispute{rows.length === 1 ? '' : 's'} · Customer booking scope only</span>}
        actions={<Button variant="secondary" disabled={loading} onClick={() => void load()}>{loading ? 'Refreshing…' : 'Refresh'}</Button>}
      />
      {data.error && <Alert>{data.error}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}
      {notice && <Alert role="status">{notice}</Alert>}
      <Panel title="Raise Dispute" bodyClassName="p-4">
        <form className="grid gap-3" onSubmit={event => { event.preventDefault(); if (!saving) void submit(); }}>
          <label className="grid gap-2">Job
            <NativeSelect className="w-full" value={selectedJobId} onChange={event => setSelectedJobId(event.target.value)}>
              <NativeSelectOption value="">Choose completed / exception job</NativeSelectOption>
              {eligibleJobs.map(job => (
                <NativeSelectOption key={job.id} value={job.id}>
                  {job.id.slice(0, 8).toUpperCase()} · {job.pickup_postcode ?? job.pickup_location ?? 'Collection'} → {job.delivery_postcode ?? job.delivery_location ?? 'Delivery'}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-2">Issue
            <Textarea rows={5} maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe what happened and what needs investigation." />
          </label>
          <p className="text-sm text-muted-foreground">Only jobs in your customer workspace can be submitted. The server verifies the job relationship before creating the dispute.</p>
          <Button type="submit" disabled={saving || !selectedJobId} className="justify-self-start">{saving ? 'Submitting…' : 'Raise dispute'}</Button>
        </form>
      </Panel>
      <Panel>
        <DataTable
          rows={rows}
          rowKey={row => row.id}
          columns={[
            { key: 'job', header: 'Job', cell: row => <strong>{row.job_id.slice(0, 8).toUpperCase()}</strong> },
            { key: 'issue', header: 'Issue', cell: row => row.description },
            { key: 'opened', header: 'Opened', cell: row => when(row.created_at) },
            { key: 'status', header: 'Status', cell: row => <StatusBadge tone={['resolved', 'closed'].includes(row.status) ? 'success' : row.status === 'investigating' ? 'warning' : 'danger'}>{row.status}</StatusBadge> },
            { key: 'resolution', header: 'Resolution', cell: row => row.resolution_note ?? 'Pending investigation' },
          ]}
          emptyTitle={loading ? 'Loading disputes…' : 'No disputes'}
          emptyDescription="Booking disputes raised by your customer company appear here."
        />
      </Panel>
    </PageContainer>
  );
}

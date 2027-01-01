'use client';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { NativeSelect } from '../../components/workspace/hercules/original/components/ui/native-select';
import { Textarea } from '../../components/workspace/hercules/original/components/ui/textarea';
import { Field, FieldLabel } from '../../components/workspace/hercules/original/components/ui/field';
import { AlertBanner } from '../../components/workspace/WorkspaceUI';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';


import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { isSupabaseConfigured, supabase } from '../../../lib/supabaseClient';
import { resolveVisibleDisputeSelection } from './visible-dispute-selection';

type DisputeStatus = 'open' | 'investigating' | 'resolved' | 'closed';

type DisputeRow = {
  id: string;
  job_id: string;
  raised_by_company_id: string;
  status: DisputeStatus;
  description: string;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  jobs: {
    id: string;
    pickup_location: string | null;
    delivery_location: string | null;
    pickup_datetime: string | null;
    delivery_datetime: string | null;
    status: string;
  } | null;
  companies: {
    id: string;
    name: string;
  } | null;
};

const STATUS_TONE = { open: 'danger', investigating: 'warning', resolved: 'success', closed: 'neutral' } as const;
export default function AdminDisputesPage() {
  const { user, hasSupabaseSession } = useAuth();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DisputeStatus>('all');
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const DISPUTES_PER_PAGE = 10;
  const [disputePage, setDisputePage] = useState(0);

  // Resolution panel state
  const [resolveStatus, setResolveStatus] = useState<DisputeStatus>('resolved');
  const [resolveNote, setResolveNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    const resolveCompany = async () => {
      if (!hasSupabaseSession || !user?.id || !isSupabaseConfigured) {
        if (!cancelled) setCompanyId(null);
        return;
      }
      if (user.companyId) {
        if (!cancelled) setCompanyId(user.companyId);
        return;
      }
      const resolved = await resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: null });
      if (!cancelled) setCompanyId(resolved);
    };
    void resolveCompany();
    return () => { cancelled = true; };
  }, [hasSupabaseSession, user?.id, user?.companyId]);

  const loadDisputes = async () => {
    if (!companyId || !isSupabaseConfigured) {
      setDisputes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const { data, error: queryError } = await supabase
      .from('job_disputes')
      .select('id, job_id, raised_by_company_id, status, description, resolution_note, resolved_at, created_at, jobs(id, pickup_location, delivery_location, pickup_datetime, delivery_datetime, status), companies:raised_by_company_id(id, name)')
      .order('created_at', { ascending: false });

    if (queryError) {
      setError(`Failed to load disputes: ${queryError.message}`);
      setDisputes([]);
      setLoading(false);
      return;
    }

    const normalized = ((data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => {
      const jobsJoin = row.jobs as DisputeRow['jobs'] | DisputeRow['jobs'][] | null | undefined;
      const companiesJoin = row.companies as DisputeRow['companies'] | DisputeRow['companies'][] | null | undefined;
      return {
        id: row.id as string,
        job_id: row.job_id as string,
        raised_by_company_id: row.raised_by_company_id as string,
        status: (row.status as DisputeStatus) ?? 'open',
        description: (row.description as string) ?? '',
        resolution_note: (row.resolution_note as string | null) ?? null,
        resolved_at: (row.resolved_at as string | null) ?? null,
        created_at: (row.created_at as string) ?? new Date().toISOString(),
        jobs: Array.isArray(jobsJoin) ? (jobsJoin[0] ?? null) : (jobsJoin ?? null),
        companies: Array.isArray(companiesJoin) ? (companiesJoin[0] ?? null) : (companiesJoin ?? null),
      } satisfies DisputeRow;
    });

    setDisputes(normalized);
    if (!selectedDisputeId && normalized[0]) {
      setSelectedDisputeId(normalized[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadDisputes();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  // Pre-fill resolution form when selected dispute changes
  useEffect(() => {
    const d = disputes.find(x => x.id === selectedDisputeId);
    if (d) {
      setResolveStatus(d.status === 'open' ? 'investigating' : d.status);
      setResolveNote(d.resolution_note ?? '');
    }
    setSaveError('');
    setSaveSuccess('');
  }, [selectedDisputeId, disputes]);

  const handleSaveResolution = async () => {
    if (!selectedDisputeId) return;
    setSaving(true);
    setSaveError('');
    setSaveSuccess('');
    const updatePayload: Record<string, unknown> = {
      status: resolveStatus,
      resolution_note: resolveNote.trim() || null,
    };
    if (resolveStatus === 'resolved' || resolveStatus === 'closed') {
      updatePayload.resolved_at = new Date().toISOString();
    }
    const { error: updateErr } = await supabase
      .from('job_disputes')
      .update(updatePayload)
      .eq('id', selectedDisputeId);
    setSaving(false);
    if (updateErr) {
      setSaveError(updateErr.message);
      return;
    }
    setSaveSuccess('Dispute updated successfully.');
    await loadDisputes();
  };

  const filtered = useMemo(
    () => disputes.filter((item) => statusFilter === 'all' || item.status === statusFilter),
    [disputes, statusFilter]
  );
  useEffect(() => {
    setDisputePage(0);
  }, [statusFilter, disputes.length]);
  // Keep the detail and mutation target bound to the same visible queue record.
  // A filter change must never display one dispute while updating another.
  const selectedDispute = filtered.find((item) => item.id === selectedDisputeId) ?? null;
  useEffect(() => {
    const visibleId = resolveVisibleDisputeSelection(filtered, selectedDisputeId);
    if (visibleId !== selectedDisputeId) setSelectedDisputeId(visibleId);
  }, [filtered, selectedDisputeId]);

  const columns: Column<DisputeRow>[] = [
    { key: 'job', header: 'Job', cell: row => <div><strong>{row.jobs?.pickup_location ?? '—'} → {row.jobs?.delivery_location ?? '—'}</strong><p className="text-xs text-muted-foreground">Job #{row.job_id.slice(0, 8)}</p></div> },
    { key: 'status', header: 'Status', cell: row => <StatusBadge tone={STATUS_TONE[row.status]}>{row.status}</StatusBadge> },
    { key: 'raised', header: 'Raised', sortValue: row => row.created_at, cell: row => new Date(row.created_at).toLocaleString('en-GB') },
    { key: 'action', header: 'Action', cell: row => <Button variant="secondary" size="sm" type="button" aria-pressed={selectedDisputeId === row.id} onClick={() => setSelectedDisputeId(row.id)}>View</Button> },
  ];

  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      <PageContainer>
        <PageHeader title="Dispute Management" description="Review and resolve disputes from the job_disputes queue."
          actions={<Button variant="secondary" type="button" onClick={() => void loadDisputes()}>Refresh</Button>}
          toolbar={<NativeSelect aria-label="Status filter" value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | DisputeStatus)}>
            <option value="all">All statuses</option><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
          </NativeSelect>} />
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Dispute queue">
            <DataTable rows={loading ? [] : filtered} columns={columns} rowKey={row => row.id}
              pageSize={DISPUTES_PER_PAGE} pageIndex={disputePage} onPageIndexChange={setDisputePage}
              boundaryControls emptyTitle={loading ? 'Loading disputes…' : 'No disputes found for the selected status.'} />
          </Panel>
          {selectedDispute && !loading && <Panel title="Dispute details" bodyClassName="space-y-4 p-4">
            <dl className="grid gap-3 text-sm">
              <div><dt className="text-muted-foreground text-xs">Dispute ID</dt><dd className="font-medium break-all">{selectedDispute.id}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Company</dt><dd className="font-medium">{selectedDispute.companies?.name ?? 'Unknown company'}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Job status</dt><dd>{selectedDispute.jobs?.status ?? '—'}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Pickup / Delivery</dt><dd>{selectedDispute.jobs?.pickup_location ?? '—'} → {selectedDispute.jobs?.delivery_location ?? '—'}</dd>
                <dd className="text-xs text-muted-foreground">{selectedDispute.jobs?.pickup_datetime ? 'Pickup: '+new Date(selectedDispute.jobs.pickup_datetime).toLocaleString('en-GB') : 'Pickup: —'}</dd>
                <dd className="text-xs text-muted-foreground">{selectedDispute.jobs?.delivery_datetime ? 'Delivery: '+new Date(selectedDispute.jobs.delivery_datetime).toLocaleString('en-GB') : 'Delivery: —'}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Description</dt><dd className="rounded-md border bg-muted/30 p-3 whitespace-pre-wrap">{selectedDispute.description}</dd></div>
              {selectedDispute.resolved_at && <div><dt className="text-muted-foreground text-xs">Resolved at</dt><dd>{new Date(selectedDispute.resolved_at).toLocaleString('en-GB')}</dd></div>}
              <div><dt className="text-muted-foreground text-xs">Raised at</dt><dd>{new Date(selectedDispute.created_at).toLocaleString('en-GB')}</dd></div>
            </dl>
            <div className="space-y-3 border-t pt-4">
              <h3 className="text-sm font-semibold">Update / Resolve Dispute</h3>
              {saveError && <AlertBanner tone="danger">{saveError}</AlertBanner>}
              {saveSuccess && <AlertBanner tone="success">{saveSuccess}</AlertBanner>}
              <Field><FieldLabel htmlFor="dispute-status">New Status</FieldLabel><NativeSelect id="dispute-status" className="w-full" value={resolveStatus} onChange={e => setResolveStatus(e.target.value as DisputeStatus)}>
                <option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
              </NativeSelect></Field>
              <Field><FieldLabel htmlFor="dispute-note">Resolution Note</FieldLabel><Textarea id="dispute-note" value={resolveNote} onChange={e => setResolveNote(e.target.value)} placeholder="Describe the outcome, investigation findings, or reason for closure…" rows={4}/></Field>
              <Button type="button" disabled={saving} onClick={() => void handleSaveResolution()}>{saving ? 'Saving…' : 'Save Resolution'}</Button>
            </div>
          </Panel>}
        </div>
      </PageContainer>
    </ProtectedRoute>
  );
}
'use client';


import { CheckCircle2, Truck, UserX, XCircle } from 'lucide-react';
import DataTable, { type Column } from '../../components/workspace/hercules/original/components/data-table';
import KpiCard from '../../components/workspace/hercules/original/components/kpi-card';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';
import RouteCell from '../../components/workspace/hercules/original/components/route-cell';
import TableToolbar from '../../components/workspace/hercules/original/components/table-toolbar';
import StatusBadge from '../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Alert } from '../../components/workspace/hercules/original/components/ui/alert';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { isMissingColumnError } from '../../../lib/supabaseSchemaCompat';
import { VEHICLE_TYPE_LABELS } from '../../../lib/vehicleTypes';
import { canonicalExecutionStatus, matchesDriverJobView, type DriverJobView } from '../../../lib/jobs/jobLifecyclePresentation';
import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import {hasCompletePodEvidence,isDeliveredAwaitingPod} from '../../../lib/jobs/podCompletion';
import { useDriverLocationPublisher } from '../../hooks/useDriverLocationPublisher';

type DriverBookingView = DriverJobView | 'current';

type DriverRow = {
  id: string;
  display_name: string | null;
  availability_status: string | null;
  status: string | null;
};

type JobRow = {
  id: string;
  status: string;
  current_status: string | null;
  pickup_location: string | null;
  pickup_postcode: string | null;
  pickup_datetime: string | null;
  delivery_location: string | null;
  delivery_postcode: string | null;
  delivery_datetime: string | null;
  vehicle_type: string | null;
  vehicle_id?: string | null;
  cargo_type: string | null;
  load_details: string | null;
  assigned_driver_id: string | null;
  awarded_carrier_company_id?: string | null;
  collection_photo_url: string | null;
  delivery_photos: string[] | null;
  pod_generated: boolean | null;
  pod_photos: string[] | null;
  delivery_signature_data: unknown;
  client_signature_name: string | null;
};

const JOB_COLUMNS = [
  'id',
  'status',
  'current_status',
  'pickup_location',
  'pickup_postcode',
  'pickup_datetime',
  'delivery_location',
  'delivery_postcode',
  'delivery_datetime',
  'vehicle_type',
  'vehicle_id',
  'cargo_type',
  'load_details',
  'assigned_driver_id',
  'awarded_carrier_company_id',
  'collection_photo_url',
  'delivery_photos',
  'pod_generated',
  'pod_photos',
  'delivery_signature_data',
  'client_signature_name',
];
const LEGACY_JOB_COLUMNS = JOB_COLUMNS.filter((column) => column !== 'vehicle_id');

const FILTERS: Array<{ id: DriverBookingView; label: string }> = [
  { id: 'current', label: 'Current' }, { id: 'all', label: 'All' }, { id: 'active', label: 'Active' }, { id: 'allocated', label: 'Allocated' },
  { id: 'loaded', label: 'Loaded' }, { id: 'in_transit', label: 'In Transit' }, { id: 'completed', label: 'Completed' },
];

function effectiveStatus(job: JobRow) {
  return canonicalExecutionStatus(job.current_status || job.status);
}
function driverJobStage(job: JobRow) {
  return classifyWorkspaceJobStage(job);
}
function matchesFilter(job: JobRow, filter: DriverBookingView) {
  if (filter === 'current') return ['allocated', 'awarded', 'in_progress'].includes(driverJobStage(job)) || isDeliveredAwaitingPod(job);
  return matchesDriverJobView(job.current_status || job.status, filter);
}
function fmtTime(value: string | null) {
  if (!value) return 'TBC';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'TBC' : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function fmtDate(value: string | null) {
  if (!value) return 'TBC';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'TBC' : date.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
}
function vehicleLabel(job: JobRow) {
  return job.vehicle_type ? (VEHICLE_TYPE_LABELS[job.vehicle_type] ?? job.vehicle_type.replace(/_/g, ' ')) : 'TBC';
}

export default function DriverJobsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isOwnerDriver = resolveWorkspaceRole(user) === 'owner_driver';
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [driver, setDriver] = useState<DriverRow | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<DriverBookingView>('current');
  const [search, setSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const [expandedJobIds, setExpandedJobIds] = useState<Set<string>>(() => new Set());

  const loadJobs = useCallback(async () => {
    if (!isSupabaseConfigured || !driverId) { setJobs([]); setLoading(false); return; }
    setLoading(true); setError('');

    const loadAssignedJobs = async (columns: readonly string[]) => supabase.from('jobs')
      .select(columns.join(', '))
      .eq('assigned_driver_id', driverId)
      .order('pickup_datetime', { ascending: true })
      .limit(75);

    const driverPromise = supabase.from('drivers')
      .select('id, display_name, availability_status, status')
      .eq('id', driverId)
      .maybeSingle();
    const firstJobsResult = await loadAssignedJobs(JOB_COLUMNS);
    const jobsResult = firstJobsResult.error && isMissingColumnError(firstJobsResult.error, 'jobs', 'vehicle_id')
      ? await loadAssignedJobs(LEGACY_JOB_COLUMNS)
      : firstJobsResult;
    const driverRes = await driverPromise;

    if (driverRes.error) setError('Your driver status could not be loaded.');
    else setDriver(driverRes.data as DriverRow | null);
    if (jobsResult.error) { setError('Assigned jobs could not be loaded. Refresh the page or try again shortly.'); setJobs([]); }
    else setJobs((jobsResult.data ?? []) as unknown as JobRow[]);
    setLoading(false);
  }, [driverId]);

  useEffect(() => { void loadJobs(); }, [loadJobs]);

  const activeJob = useMemo(
    () => jobs.find((job) => driverJobStage(job) === 'in_progress') ?? null,
    [jobs],
  );
  useDriverLocationPublisher(activeJob ? effectiveStatus(activeJob) : undefined, Boolean(activeJob), activeJob?.id);

  const filteredJobs = useMemo(() => jobs.filter((job) => matchesFilter(job, filter) && [job.id,job.pickup_location,job.pickup_postcode,job.delivery_location,job.delivery_postcode,job.vehicle_type,job.cargo_type,workspaceJobOperationalLabel(job)].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>{
    const priority=(job:JobRow)=>driverJobStage(job)==='in_progress'?0:isDeliveredAwaitingPod(job)?1:['allocated','awarded'].includes(driverJobStage(job))?2:driverJobStage(job)==='completed'?3:4;
    const difference=priority(a)-priority(b);
    return difference || String(a.pickup_datetime??'').localeCompare(String(b.pickup_datetime??''));
  }), [filter, jobs, search]);
  const countFor = (target: DriverBookingView) => jobs.filter((job) => matchesFilter(job, target)).length;
  const driverStatus = driver?.availability_status ?? driver?.status ?? 'Not recorded';
  const allVisibleExpanded = filteredJobs.length > 0 && filteredJobs.every((job) => expandedJobIds.has(job.id));

  const toggleExpandAll = () => {
    const expanding = !allVisibleExpanded;
    setExpandedJobIds((current) => {
      const next = new Set(current);
      for (const job of filteredJobs) {
        if (expanding) next.add(job.id);
        else next.delete(job.id);
      }
      return next;
    });
  };

  const toggleJob = (jobId: string) => {
    setExpandedJobIds((current) => {
      const next = new Set(current);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  // Presentation transferred from original 4179 routes/_app/jobs.tsx:
  // PageContainer, PageHeader, KPI cards, Panel, TableToolbar and DataTable.
  // The assigned-driver result above is narrower than the original demo model:
  // no commercial values/customer/other-driver fields are inferred or queried.
  const openBooking = (job: JobRow) => router.push('/driver/jobs/' + job.id);
  const metric = (n: number) => loading || error || !driverId ? null : String(n);
  const podState = (job: JobRow) => hasCompletePodEvidence(job) ? 'POD complete'
    : isDeliveredAwaitingPod(job) ? 'POD action required' : null;
  const columns: Column<JobRow>[] = [
    { key: 'ref', header: 'Job', cell: job => <button type="button" className="font-mono text-xs font-medium" aria-label={'Open job '+job.id.slice(0,8).toUpperCase()} onClick={event => { event.stopPropagation(); openBooking(job); }}>{job.id.slice(0,8).toUpperCase()}</button>, sortValue: job => job.id },
    { key: 'route', header: 'Route', cell: job => <RouteCell origin={{city:job.pickup_location ?? 'Collection not supplied',region:job.pickup_postcode ?? ''}} destination={{city:job.delivery_location ?? 'Delivery not supplied',region:job.delivery_postcode ?? ''}} /> },
    { key: 'carrier', header: 'Carrier / driver', className: 'max-xl:hidden', cell: job => <div className="flex flex-col"><span>{job.awarded_carrier_company_id ? 'Carrier awarded' : 'Carrier not recorded'}</span><span className="text-xs text-muted-foreground">{driver?.display_name ?? (isOwnerDriver ? 'Assigned transport' : 'Assigned to you')}</span></div> },
    { key: 'collect', header: 'Collection', className: 'max-md:hidden', cell: job => [fmtDate(job.pickup_datetime),fmtTime(job.pickup_datetime)].join(' '), sortValue: job => job.pickup_datetime },
    { key: 'delivery', header: 'Delivery', className: 'max-md:hidden', cell: job => [fmtDate(job.delivery_datetime),fmtTime(job.delivery_datetime)].join(' '), sortValue: job => job.delivery_datetime },
    { key: 'status', header: 'Status', cell: job => <div className="flex flex-col gap-1"><StatusBadge tone={driverJobStage(job)==='completed'?'success':driverJobStage(job)==='cancelled'?'danger':isDeliveredAwaitingPod(job)?'warning':'primary'}>{workspaceJobOperationalLabel(job)}</StatusBadge>{podState(job) && <span className="text-xs text-muted-foreground">{podState(job)}</span>}</div>, sortValue: job => effectiveStatus(job) },
    { key: 'actions', header: 'Actions', cell: job => <div className="flex flex-wrap gap-1" onClick={event => event.stopPropagation()}><Button variant="secondary" size="sm" aria-expanded={expandedJobIds.has(job.id)} onClick={() => toggleJob(job.id)}>{expandedJobIds.has(job.id) ? 'Hide Details' : 'View Details'}</Button><Button variant={driverJobStage(job)==='in_progress'?'positive':'secondary'} size="sm" onClick={() => openBooking(job)}>{driverJobStage(job)==='in_progress'?'Continue execution':'Open booking'}</Button></div> },
  ];
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <div className="hercules-original-surface" data-hercules-driver-jobs>
        <PageContainer>
          <PageHeader eyebrow="Operations" title="My Jobs"
            description="Your assigned bookings, from allocation and execution to verified proof of delivery."
            meta={<StatusBadge tone={driverStatus==='available'?'success':'neutral'}>{driverStatus.replace(/_/g,' ')}</StatusBadge>}
            actions={<><Button variant="secondary" onClick={() => router.push('/driver/history')}>Open Diary</Button><Button variant="secondary" onClick={() => void loadJobs()} disabled={loading}>{loading?'Refreshing...':'Refresh'}</Button></>}
          />
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Allocated" value={metric(countFor('allocated'))} icon={UserX} tone="accent" />
            <KpiCard label="On the road" value={metric(jobs.filter(job=>driverJobStage(job)==='in_progress').length)} icon={Truck} />
            <KpiCard label="Completed" value={metric(jobs.filter(job=>driverJobStage(job)==='completed').length)} icon={CheckCircle2} tone="success" />
            <KpiCard label="Cancelled or failed" value={metric(jobs.filter(job=>driverJobStage(job)==='cancelled'||['failed_collection','failed_delivery','failed'].includes(effectiveStatus(job))).length)} icon={XCircle} tone="danger" />
          </div>
          <Panel title="Execution context" bodyClassName="p-4">
            <p className="text-sm text-muted-foreground">{loading ? 'Loading assigned work...' : !driverId || error ? 'Assigned work unavailable.' : jobs.length+' assigned · '+countFor('current')+' current · '+jobs.filter(isDeliveredAwaitingPod).length+' awaiting POD'}</p>
            <p className="text-sm text-muted-foreground">Current execution: {activeJob ? (activeJob.pickup_postcode ?? activeJob.pickup_location ?? 'Collection')+' to '+(activeJob.delivery_postcode ?? activeJob.delivery_location ?? 'Delivery') : 'No active job'} · Vehicle: {activeJob?vehicleLabel(activeJob):'No job currently in execution'}</p>
          </Panel>
          <Panel>
            <TableToolbar<DriverBookingView> search={search} onSearch={value=>{setSearch(value);setPageIndex(0);}} placeholder="Search assigned jobs" value={filter} onChange={value=>{setFilter(value);setPageIndex(0);}} filters={FILTERS.map(item=>({ value:item.id,label:item.label,count:loading||error||!driverId?undefined:countFor(item.id) }))}>
              <Button variant="secondary" size="sm" aria-expanded={allVisibleExpanded} disabled={!filteredJobs.length} onClick={toggleExpandAll}>{allVisibleExpanded?'Collapse all jobs':'Expand all jobs'}</Button>
            </TableToolbar>
            <DataTable rows={filteredJobs} columns={columns} rowKey={job=>job.id} onRowClick={openBooking} pageSize={12} pageIndex={pageIndex} onPageIndexChange={setPageIndex} emptyTitle={loading?'Loading jobs...':error||!driverId?'Assigned jobs unavailable':'No jobs in this status'} renderExpandedRow={job=>expandedJobIds.has(job.id)?<div className="grid grid-cols-2 gap-3 p-3 lg:grid-cols-3 text-sm">
              <div><p className="text-xs text-muted-foreground">Pickup</p>{fmtDate(job.pickup_datetime)} {fmtTime(job.pickup_datetime)}</div>
              <div><p className="text-xs text-muted-foreground">Delivery</p>{fmtDate(job.delivery_datetime)} {fmtTime(job.delivery_datetime)}</div>
              <div><p className="text-xs text-muted-foreground">Vehicle</p>{vehicleLabel(job)}</div>
              <div><p className="text-xs text-muted-foreground">Cargo</p>{job.cargo_type?.replace(/_/g,' ')??'Cargo not specified'}</div>
              <div><p className="text-xs text-muted-foreground">Evidence</p>{podState(job)??(driverJobStage(job)==='completed'?'Review POD in booking':'Pending execution')}</div>
              <div><p className="text-xs text-muted-foreground">Execution</p>Transport status and POD evidence remain managed through the authorised job execution workflow.</div>
            </div>:null}/>
          </Panel>
        </PageContainer>
      </div>
    </ProtectedRoute>
  );
}

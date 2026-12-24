'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { classifyWorkspaceJobStage, isCompanyExecutionJob, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';
import { useCompanyWorkspaceData } from '../../../components/workspace/useCompanyWorkspaceData';
import PageContainer from '../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../components/workspace/hercules/original/components/panel';
import DataTable from '../../../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../../../components/workspace/hercules/original/components/status-badge';
import { Button } from '../../../components/workspace/hercules/original/components/ui/button';
import { useAuth } from '../../../components/AuthContext';
import '../../../components/workspace/hercules/original/hercules-source-scoped.css';

const when = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';

export default function FleetJobsPage() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();
  const { user } = useAuth();
  const scopeReady = !!user?.companyId && user.companyId === data.companyId;
  const driverById = useMemo(() => new Map(data.drivers.map((driver) => [driver.id, driver])), [data.drivers]);

  const jobs = useMemo(
    () => data.jobs
      .filter((job) => scopeReady && isCompanyExecutionJob(job, data.companyId))
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))),
    [data.companyId, data.jobs, scopeReady],
  );

  const stageOf = (job: (typeof jobs)[number]) => {
    const stage = classifyWorkspaceJobStage(job);
    if (stage === 'completed') return { label: 'Completed', tone: 'success' as const };
    if (stage === 'in_progress') return { label: 'Active', tone: 'success' as const };
    if (stage === 'allocated') return { label: 'Allocated', tone: 'primary' as const };
    if (stage === 'awarded') return { label: 'Won / Unallocated', tone: 'warning' as const };
    if (stage === 'cancelled' || stage === 'disputed' || stage === 'expired') return { label: stage, tone: 'danger' as const };
    return { label: 'Won / Received', tone: 'warning' as const };
  };

  return (
    <div className="hercules-original-surface"><PageContainer>
      <PageHeader
        eyebrow="Fleet operations"
        title="Jobs"
        description="All work contractually won by this carrier company, from received award through allocation, execution and completion."
      />
      <Panel title="Carrier-won job register" description="Jobs owned by this company as a load poster but awarded to another carrier are excluded from this Fleet register.">
        <DataTable
          rowKey={row => row.id}
          columns={['Stage', 'Route', 'Pickup', 'Driver', 'Vehicle required', 'Delivery evidence', 'Status', 'Action'].map((header,index)=>({key:String(index),header,cell:(row:{id:string;cells:React.ReactNode[]})=>row.cells[index]}))}
          rows={jobs.map((job) => {
            const stage = stageOf(job);
            const canonicalStage = classifyWorkspaceJobStage(job);
            const needsAllocation = canonicalStage === 'awarded';
            const canReallocate = canonicalStage === 'allocated' && Boolean(job.assigned_driver_id);
            const driver = job.assigned_driver_id ? driverById.get(job.assigned_driver_id) : undefined;
            const evidenceCount = Array.isArray(job.delivery_photos) ? job.delivery_photos.length : 0;
            return {id:job.id,cells:[
              <StatusBadge key="stage" tone={stage.tone}>{stage.label}</StatusBadge>,
              <strong key="route">{job.pickup_postcode ?? job.pickup_location ?? 'Collection'} → {job.delivery_postcode ?? job.delivery_location ?? 'Delivery'}</strong>,
              when(job.pickup_datetime),
              driver?.display_name ?? driver?.email ?? (job.assigned_driver_id ? 'Assigned driver' : 'Unallocated'),
              (job.vehicle_type ?? 'Not specified').replace(/_/g, ' '),
              evidenceCount > 0 ? `${evidenceCount} photo/file(s)` : canonicalStage === 'completed' ? 'No delivery evidence recorded' : 'Pending execution',
              <StatusBadge key="status" tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge>,
              <span key="action" style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <Button
                  variant={needsAllocation ? 'default' : 'secondary'} size="sm"
                  onClick={() => router.push(needsAllocation ? `/admin/fleet/assignments?job=${job.id}` : `/admin/jobs/${job.id}`)}
                >
                  {needsAllocation ? 'Allocate' : 'Open'}
                </Button>
                {canReallocate ? <Button variant="secondary" size="sm" onClick={() => router.push(`/admin/fleet/assignments?job=${job.id}`)}>Reallocate</Button> : null}
              </span>,
            ]};
          })}
          emptyTitle={!scopeReady || data.loading || data.error ? "Fleet job records unavailable or loading" : "No carrier-won Fleet jobs"}
        />
      </Panel>
    </PageContainer></div>
  );
}

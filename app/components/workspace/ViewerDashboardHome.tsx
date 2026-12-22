'use client';

import Link from 'next/link';
import { CircleAlert, CircleCheck, ClipboardList, Truck } from 'lucide-react';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { getWorkspaceDatasetMetricValue, useCompanyWorkspaceData, type WorkspaceJob } from './useCompanyWorkspaceData';
import { exceptionStatuses, metricDetail, metricValue, unavailable, when } from './AdminDashboardShared';
import DataTable, { type Column } from './hercules/original/components/data-table';
import KpiCard from './hercules/original/components/kpi-card';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import StatusBadge from './hercules/original/components/status-badge';
import { buttonVariants } from './hercules/original/components/ui/button';

const jobsHref = '/admin/jobs';
const reports = [
  { label: 'Jobs', href: jobsHref },
  { label: 'Diary', href: '/admin/diary' },
  { label: 'Event Log', href: '/admin/event-log' },
];
const columns: Column<WorkspaceJob>[] = [
  { key: 'route', header: 'Route', cell: job => <strong>{job.pickup_location ?? 'Collection'} → {job.delivery_location ?? 'Delivery'}</strong> },
  { key: 'pickup', header: 'Pickup', cell: job => when(job.pickup_datetime) },
  { key: 'delivery', header: 'Delivery', cell: job => when(job.delivery_datetime) },
  { key: 'status', header: 'Status', cell: job => <StatusBadge tone="neutral">{workspaceJobOperationalLabel(job)}</StatusBadge> },
  { key: 'open', header: 'Open', cell: job => <Link className={buttonVariants({ variant: 'outline' })} href={jobsHref + '/' + job.id}>Open</Link> },
];

export default function ViewerDashboardHome() {
  const data = useCompanyWorkspaceData();
  const completed = data.jobs.filter(job => classifyWorkspaceJobStage(job) === 'completed');
  const exceptions = data.jobs.filter(job => exceptionStatuses.has(normalizedJobStatus(job)));
  const format = (value: number | string | null) => value === null ? null : String(value);

  return (
    <div className="hercules-original-surface">
      <PageContainer>
        <PageHeader title="Reports & Statistics" description="Read-only operational position." />
        {data.error ? <p role="alert" className="text-destructive">{data.error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Jobs visible" value={format(getWorkspaceDatasetMetricValue(data.datasets.jobs, rows => rows.length))} hint={metricDetail(data, ['jobs'], 'Read-only record set')} icon={ClipboardList} to={jobsHref} />
          <KpiCard label="Active jobs" value={format(getWorkspaceDatasetMetricValue(data.datasets.jobs, rows => rows.filter(job => classifyWorkspaceJobStage(job) === 'in_progress').length))} hint={metricDetail(data, ['jobs'], 'In progress')} icon={Truck} to={jobsHref} />
          <KpiCard label="Completed" value={format(metricValue(data, ['jobs'], () => completed.length))} hint={metricDetail(data, ['jobs'], 'Delivered, completed, invoiced or paid')} icon={CircleCheck} to={jobsHref} />
          <KpiCard label="Exceptions" value={format(metricValue(data, ['jobs'], () => exceptions.length))} hint={metricDetail(data, ['jobs'], 'Visible follow-up items')} icon={CircleAlert} tone={exceptions.length ? 'danger' : 'success'} to={jobsHref} />
        </div>
        <Panel title="Reports" description="Read-only routes available to this workspace." bodyClassName="flex flex-wrap gap-2 p-4">
          {reports.map(report => <Link key={report.href} className={buttonVariants({ variant: 'outline' })} href={report.href}>{report.label}</Link>)}
        </Panel>
        <Panel title="Activity at a glance" description="Latest jobs available to this read-only workspace." actions={<Link className={buttonVariants({ variant: 'outline' })} href={jobsHref}>View all</Link>}>
          <DataTable rows={data.jobs.slice(0, 12)} columns={columns} rowKey={job => job.id} emptyTitle={unavailable(data, ['jobs']) ? 'Job data unavailable' : 'No jobs visible'} emptyDescription="" />
        </Panel>
      </PageContainer>
    </div>
  );
}

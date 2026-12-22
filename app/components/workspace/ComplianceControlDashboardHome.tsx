'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { workspaceJobOperationalLabel } from '../../../lib/jobs/workspaceJobStage';
import { useCompanyWorkspaceData, type WorkspaceDocument, type WorkspaceJob } from './useCompanyWorkspaceData';
import { CalendarClock, CircleCheck, Clock, FileWarning, TriangleAlert, UserX } from 'lucide-react';
import { AlertBanner } from './WorkspaceUI';
import './hercules/original/hercules-source-scoped.css';
import DataTable, { type Column } from './hercules/original/components/data-table';
import KpiCard from './hercules/original/components/kpi-card';
import PageContainer from './hercules/original/components/page-container';
import PageHeader from './hercules/original/components/page-header';
import Panel from './hercules/original/components/panel';
import StatusBadge from './hercules/original/components/status-badge';
import { Button, buttonVariants } from './hercules/original/components/ui/button';
import {
  daysUntil,
  exceptionStatuses,
  kpiValue,
  unavailable,
} from './AdminDashboardShared';

type ComplianceDocumentState = 'rejected' | 'expired' | 'pending' | 'due7' | 'due30' | 'current';

const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();

function complianceDocumentState(document: WorkspaceDocument): ComplianceDocumentState {
  const status = normalise(document.status);
  const days = daysUntil(document.expiry_date);
  if (status === 'rejected') return 'rejected';
  if (status === 'expired' || (days !== null && days < 0)) return 'expired';
  if (['pending', 'under_review'].includes(status)) return 'pending';
  if (days !== null && days <= 7) return 'due7';
  if (days !== null && days <= 30) return 'due30';
  return 'current';
}

const linkClass = 'cursor-pointer text-xs font-medium text-primary hover:underline';
const REPORT_LINKS = [
  ['Document verification', '/admin/documents'], ['Expiry register', '/admin/documents/expiry'],
  ['Driver records', '/admin/drivers'], ['Vehicle records', '/admin/vehicles'], ['Incidents', '/admin/incidents'],
] as const;

export default function ComplianceControlDashboardHome() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();

  const documents = data.driverDocuments.concat(data.vehicleDocuments);
  const documentState = new Map(documents.map((document) => [document.id, complianceDocumentState(document)]));
  const rejected = documents.filter((document) => documentState.get(document.id) === 'rejected');
  const expired = documents.filter((document) => documentState.get(document.id) === 'expired');
  const due7 = documents.filter((document) => documentState.get(document.id) === 'due7');
  const due30 = documents.filter((document) => documentState.get(document.id) === 'due30');
  const pending = documents.filter((document) => documentState.get(document.id) === 'pending');
  const current = documents.filter((document) => documentState.get(document.id) === 'current');
  const incidents = data.jobs.filter((job) => exceptionStatuses.has(job.current_status ?? job.status));

  const driverById = new Map(data.drivers.map((driver) => [driver.id, driver]));
  const vehicleById = new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle]));

  const entityName = (document: WorkspaceDocument) => {
    if (document.driver_id) {
      const driver = driverById.get(document.driver_id);
      return driver?.display_name ?? driver?.email ?? `Driver ${document.driver_id.slice(0, 8).toUpperCase()}`;
    }
    if (document.vehicle_id) {
      const vehicle = vehicleById.get(document.vehicle_id);
      const makeModel = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ');
      return vehicle?.reg_plate ?? makeModel ?? vehicle?.type?.replace(/_/g, ' ') ?? `Vehicle ${document.vehicle_id.slice(0, 8).toUpperCase()}`;
    }
    return 'Company';
  };

  const priorityDocuments = documents
    .filter((document) => documentState.get(document.id) !== 'current')
    .sort((a, b) => {
      const rank: Record<ComplianceDocumentState, number> = { rejected: 0, expired: 1, due7: 2, pending: 3, due30: 4, current: 5 };
      const stateDelta = rank[documentState.get(a.id) ?? 'current'] - rank[documentState.get(b.id) ?? 'current'];
      if (stateDelta !== 0) return stateDelta;
      const aTime = a.expiry_date ? new Date(a.expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.expiry_date ? new Date(b.expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

  const queueStatus = (document: WorkspaceDocument) => {
    const state = documentState.get(document.id) ?? 'current';
    if (state === 'rejected') return { label: 'Rejected', tone: 'danger' as const };
    if (state === 'expired') return { label: 'Expired', tone: 'danger' as const };
    if (state === 'due7') return { label: 'Due within 7 days', tone: 'warning' as const };
    if (state === 'due30') return { label: 'Due within 30 days', tone: 'warning' as const };
    if (state === 'pending') return { label: 'Pending review', tone: 'info' as const };
    return { label: document.status ?? 'No local alert', tone: 'neutral' as const };
  };

  const documentsUnavailable = unavailable(data, ['driverDocuments', 'vehicleDocuments']);
  const incidentsUnavailable = unavailable(data, ['jobs']);

  const documentMetric = (value: () => number) => kpiValue(data, ['driverDocuments', 'vehicleDocuments'], value);
  const documentColumns: Column<WorkspaceDocument>[] = [
    { key: 'document', header: 'Document', cell: (document) => document.doc_type?.replace(/_/g, ' ') ?? 'Document' },
    { key: 'entity', header: 'Driver / Vehicle', cell: (document) => <span className="font-medium">{entityName(document)}</span> },
    { key: 'expiry', header: 'Expiry', className: 'max-md:hidden', sortValue: (document) => document.expiry_date ?? null, cell: (document) => document.expiry_date ? new Date(document.expiry_date).toLocaleDateString('en-GB') : 'No expiry date' },
    { key: 'status', header: 'Status', cell: (document) => { const state = queueStatus(document); return <StatusBadge tone={state.tone}>{state.label}</StatusBadge>; } },
    { key: 'review', header: 'Review', align: 'right', cell: () => <Button size="sm" variant="outline" onClick={() => router.push('/admin/documents')}>Review</Button> },
  ];
  const incidentColumns: Column<WorkspaceJob>[] = [
    { key: 'route', header: 'Route', cell: (job) => <span className="font-medium">{job.pickup_location ?? 'Collection'} → {job.delivery_location ?? 'Delivery'}</span> },
    { key: 'status', header: 'Status', cell: (job) => <StatusBadge tone="danger">{workspaceJobOperationalLabel(job)}</StatusBadge> },
    { key: 'open', header: 'Open', align: 'right', cell: () => <Button size="sm" variant="outline" onClick={() => router.push('/admin/incidents')}>Review</Button> },
  ];

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader
        eyebrow="Compliance workspace"
        title="Compliance Dashboard"
        description="Verification, expiry and compliance position."
        actions={<Button variant="outline" disabled={data.loading} onClick={() => void data.refresh()}>Refresh</Button>}
      />
      {data.error ? <AlertBanner>{data.error}</AlertBanner> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-label="Compliance operational signals">
        <KpiCard label="Expired" value={documentMetric(() => expired.length)} hint={rejected.length ? `${rejected.length} rejected also require review` : 'Immediate renewal'} icon={FileWarning} tone={expired.length || rejected.length ? 'danger' : 'success'} to="/admin/documents/expiry" />
        <KpiCard label="Due 7d" value={documentMetric(() => due7.length)} hint="Urgent expiry window" icon={CalendarClock} tone={due7.length ? 'warning' : 'success'} to="/admin/documents/expiry" />
        <KpiCard label="Due 30d" value={documentMetric(() => due30.length)} hint="Upcoming expiry" icon={CalendarClock} tone="accent" to="/admin/documents/expiry" />
        <KpiCard label="Pending" value={documentMetric(() => pending.length)} hint="Verification required" icon={Clock} tone="info" to="/admin/documents" />
        <KpiCard label="Inactive Accounts" value={kpiValue(data, ['drivers'], () => data.datasets.drivers.data.filter((driver) => normalise(driver.status) !== 'active').length)} hint="Inactive or blocked drivers" icon={UserX} tone="danger" to="/admin/drivers" />
        <KpiCard label="Incidents" value={kpiValue(data, ['jobs'], () => incidents.length)} hint="Compliance follow-up" icon={TriangleAlert} tone={incidents.length ? 'danger' : 'success'} to="/admin/incidents" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Priority documents" description="Priority verification and expiry work." actions={<Link href="/admin/documents" className={linkClass}>View all</Link>}>
          <DataTable rows={priorityDocuments} columns={documentColumns} rowKey={(document) => document.id} pageSize={8}
            emptyTitle={documentsUnavailable ? 'Document data unavailable' : 'No priority documents'} emptyDescription={documentsUnavailable ? 'Refresh to retry the connection.' : 'Nothing is rejected, expiring or awaiting review.'} />
        </Panel>
        <Panel title="Incidents requiring follow-up" description="Operational incidents visible to compliance." actions={<Link href="/admin/incidents" className={linkClass}>Incidents</Link>}>
          <DataTable rows={incidents} columns={incidentColumns} rowKey={(job) => job.id} pageSize={5}
            emptyTitle={incidentsUnavailable ? 'Incident data unavailable' : 'No compliance incidents'} emptyDescription={incidentsUnavailable ? 'Refresh to retry the connection.' : 'Reported exceptions appear here.'} />
        </Panel>
        <Panel title="Compliance coverage" description={documentsUnavailable ? 'Document data unavailable' : `${documents.length} recorded documents across driver and vehicle records.`}>
          <div className="grid grid-cols-2 gap-3 p-4">
            <KpiCard label="No local alert" value={documentMetric(() => current.length)} icon={CircleCheck} tone="success" />
            <KpiCard label="Due within 30 days" value={documentMetric(() => due7.length + due30.length)} icon={CalendarClock} tone="warning" />
            <KpiCard label="Expired / rejected" value={documentMetric(() => expired.length + rejected.length)} icon={FileWarning} tone="danger" />
            <KpiCard label="Pending review" value={documentMetric(() => pending.length)} icon={Clock} tone="info" />
          </div>
        </Panel>
        <Panel title="Reports" description="Verification and compliance registers.">
          <nav aria-label="Compliance reports" className="flex flex-wrap gap-2 p-4">
            {REPORT_LINKS.map(([label, href]) => <Link key={href} href={href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{label}</Link>)}
          </nav>
        </Panel>
      </div>
    </PageContainer>
  );
}

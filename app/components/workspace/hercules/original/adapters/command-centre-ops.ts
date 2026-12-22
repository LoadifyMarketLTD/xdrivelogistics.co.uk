import { adaptLiveMap } from './live-map-ops';
import { companyPipeline, revenueTrend, insuranceActions, type Agreement, type CompanyInsuranceDocument } from '../../company-metrics';
import { deriveCompanyOperationalOverview, companyJobReference } from '../../../companyOperationalOverview';
import { money, unavailable } from '../../../AdminDashboardShared';
import { classifyWorkspaceJobStage } from '../../../../../../lib/jobs/workspaceJobStage';
import { toCanonicalInvoiceDisplayStatus } from '../../../../../../lib/invoiceStatus';
import type { WorkspaceDataState, WorkspaceDatasetKey, WorkspaceJob } from '../../../useCompanyWorkspaceData';
import type { DashboardAlert } from '../components/alert-item';
import { formatNumber, formatPct, plural } from '../lib/format';
import { pctChange } from '../lib/collections';

const ukDay = (value: string | number | Date) => new Date(value).toLocaleDateString('en-GB', { timeZone: 'Europe/London' });

/** Executive figures from authenticated XDrive datasets. A figure without a complete source stays null, shown as "Unavailable". */
export function adaptCommandCentre(data: WorkspaceDataState, agreements: { data: Agreement[] | null; loading: boolean }, documents: CompanyInsuranceDocument[] | null, now = Date.now()) {
  const overview = deriveCompanyOperationalOverview(data);
  const stages = companyPipeline(data.jobs, data.companyId);
  const map = adaptLiveMap(data, stages.live, now);
  const ready = (keys: WorkspaceDatasetKey[]) => !data.loading && !!data.companyId && !unavailable(data, keys) && keys.every((key) => !data.datasets[key].limitedData);
  const count = (keys: WorkspaceDatasetKey[], value: number) => (ready(keys) ? value : null);
  const text = (keys: WorkspaceDatasetKey[], value: number) => (ready(keys) ? formatNumber(value) : null);
  const overdueInvoices = overview.receivables.filter((i) => toCanonicalInvoiceDisplayStatus(i.status, i.due_date, i.payment_status) === 'Overdue');
  const total = (rows: typeof overdueInvoices) =>
    ready(['invoices']) && rows.every((i) => typeof i.amount === 'number' && Number.isFinite(i.amount) && i.currency === 'GBP')
      ? money([...new Map(rows.map((i) => [i.id, i])).values()].reduce((n, i) => n + (i.amount ?? 0), 0))
      : null;

  const trend = ready(['jobs']) ? revenueTrend(data.jobs, data.companyId, agreements.data) : null;
  const current = trend?.at(-1);
  const previous = trend?.at(-2);
  const liveVehicles = new Set(stages.live.map((j) => j.vehicle_id).filter(Boolean));
  const known = stages.live.every((j) => !!j.vehicle_id) && [...liveVehicles].every((id) => data.vehicles.some((v) => v.id === id));
  const utilisation = ready(['vehicles', 'jobs']) && data.vehicles.length > 0 && known ? formatPct((liveVehicles.size / data.vehicles.length) * 100) : null;
  const compliance = ready(['vehicles', 'vehicleDocuments']) ? insuranceActions(data.companyId, data.vehicles, data.vehicleDocuments, documents) : null;

  const reminder = (job: WorkspaceJob, prefix: string, title: string, severity: DashboardAlert['severity']): DashboardAlert => ({ id: prefix + job.id, title, detail: companyJobReference(job), jobId: job.id, severity, at: null });
  const jobAlerts = ready(['jobs'])
    ? [
        ...overview.overdue.map((j) => reminder(j, 'late-', 'Overdue delivery', 'critical')),
        ...stages.waiting.map((j) => reminder(j, 'waiting-', 'Awaiting driver', 'warning')),
        ...overview.pod.map((j) => reminder(j, 'pod-', 'POD outstanding', 'warning')),
      ]
    : [];
  const complianceAlerts: DashboardAlert[] = (compliance?.actions ?? []).map((a) => ({ id: a.key, title: 'Insurance compliance', detail: a.label, severity: 'warning', at: null, href: a.href }));
  const alerts = [...jobAlerts, ...complianceAlerts];
  const alertsComplete = ready(['jobs']) && compliance !== null;

  const collectionsToday = overview.todayJobs.filter((j) => classifyWorkspaceJobStage(j) !== 'completed' && j.pickup_datetime && ukDay(j.pickup_datetime) === ukDay(now)).length;
  const invoicedJobs = new Set(data.invoices.filter((i) => i.document_type !== 'credit_note' && i.status !== 'draft' && i.job_id).map((i) => i.job_id)).size;

  return {
    map,
    kpis: {
      live: text(['jobs'], stages.live.length),
      liveHint: ready(['jobs']) ? `${overview.overdue.length} delayed` : undefined,
      week: current ? money(current.revenue) : null,
      weekDelta: current && previous && previous.revenue > 0 ? pctChange(current.revenue, previous.revenue) : undefined,
      openLoads: text(['jobs'], overview.openLoads.length),
      openLoadsHint: ready(['jobs', 'bids']) ? `${plural(overview.receivedQuotes.length, 'quote')} pending` : undefined,
      utilisation,
      utilisationHint: ready(['drivers']) ? `${plural(overview.availableDrivers.length, 'driver')} available` : undefined,
      overdue: total(overdueInvoices),
      overdueHint: ready(['invoices']) ? plural(overdueInvoices.length, 'invoice') : undefined,
    },
    mapDescription: ready(['jobs', 'drivers']) ? `${plural(stages.live.length, 'live job')} · ${plural(overview.availableDrivers.length, 'driver')} available` : 'Operational data unavailable',
    alerts,
    alertsDescription: alertsComplete ? `${alerts.length} open` : 'Some alert sources are unavailable',
    alertsComplete,
    weeks: trend ? trend.map((w) => ({ week: w.week, valuePence: Math.round(w.revenue * 100) })) : null,
    trendMessage: data.loading || agreements.loading ? 'Loading verified revenue…' : 'Revenue unavailable: complete GBP net agreements and collection dates are required.',
    pipeline: [
      { label: 'Open loads', value: count(['jobs'], overview.openLoads.length), to: '/admin/jobs?view=my-loads' },
      { label: 'Quoted', value: count(['jobs', 'bids'], overview.quotesToReview.length), to: '/admin/bids' },
      { label: 'Awaiting driver', value: count(['jobs'], stages.waiting.length + stages.pendingAcceptance.length), to: '/admin/jobs' },
      { label: 'Live', value: count(['jobs'], stages.live.length), to: '/admin/freight-vision' },
      // XDrive exposes no verified completion timestamp here, so a 14-day delivered count is not claimed.
      { label: 'Delivered (14d)', value: null, to: '/admin/pod' },
      { label: 'Invoiced', value: count(['invoices'], invoicedJobs), to: '/admin/invoices' },
    ],
    today: {
      collections: text(['jobs'], collectionsToday),
      podExceptions: text(['jobs'], overview.pod.length),
      receivables: total(overview.receivables),
    },
    jobsReady: ready(['jobs']),
  };
}
export type CommandCentreModel = ReturnType<typeof adaptCommandCentre>;

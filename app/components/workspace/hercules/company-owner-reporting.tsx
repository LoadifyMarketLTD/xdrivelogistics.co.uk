'use client';

// Company owner and carrier admin reporting on original Hercules components. The records, periods and
// lifecycle rules are the existing XDrive ones; the Company Dashboard above it is the original page.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileClock, PoundSterling } from 'lucide-react';

import type { WorkspaceDataState, WorkspaceJob } from '../useCompanyWorkspaceData';
import { daysUntil, exceptionStatuses, metricValue, money } from '../AdminDashboardShared';
import { companyJobReference } from '../companyOperationalOverview';
import {
  classifyWorkspaceJobStage,
  fleetQueueStage,
  isCompanyExecutionJob,
  workspaceJobOperationalLabel,
  workspaceJobPresentationStatus,
} from '../../../../lib/jobs/workspaceJobStage';
import { toCanonicalInvoiceDisplayStatus } from '../../../../lib/invoiceStatus';
import { supabase } from '../../../../lib/supabaseClient';
import { tone } from './my-loads-detail-adapter';
import './original/hercules-source-scoped.css';
import JobList, { type DashboardJob } from './original/components/job-list';
import KpiCard from './original/components/kpi-card';
import PageContainer from './original/components/page-container';
import Panel from './original/components/panel';
import ProgressBar from './original/components/progress-bar';
import { RecordRow, RecordRows } from './original/components/record-rows';
import StatusBadge from './original/components/status-badge';
import { Button } from './original/components/ui/button';
import { Input } from './original/components/ui/input';
import { NativeSelect, NativeSelectOption } from './original/components/ui/native-select';

const normalise = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
const jobStatus = (job: WorkspaceJob) => normalise(job.current_status ?? job.status);

const isUnallocatedJob = (job: WorkspaceJob) =>
  workspaceJobPresentationStatus(job) === 'awarded' || fleetQueueStage(job) === 'unallocated';

const isDeliveryEvidenceMissingJob = (job: WorkspaceJob) =>
  classifyWorkspaceJobStage(job) === 'completed' && (job.delivery_photos?.length ?? 0) === 0;

const isExceptionJob = (job: WorkspaceJob) => {
  const status = jobStatus(job);
  return status !== 'cancelled' && exceptionStatuses.has(status);
};

export const isCarrierAttentionJob = (job: WorkspaceJob) =>
  isExceptionJob(job) || isUnallocatedJob(job) || isDeliveryEvidenceMissingJob(job);

type FeedbackMode = 'received' | 'given';

type FeedbackSummary = {
  received: { count: number; average: number | null };
  given: { count: number; average: number | null };
};

type WatchlistSummary = {
  total: number;
  fullyCompliant: number;
  aboutToExpire: number;
  updatesNeeded: number;
};

const emptyFeedback: FeedbackSummary = {
  received: { count: 0, average: null },
  given: { count: 0, average: null },
};

const emptyWatchlist: WatchlistSummary = {
  total: 0,
  fullyCompliant: 0,
  aboutToExpire: 0,
  updatesNeeded: 0,
};

function percentage(numerator: number, denominator: number) {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : null;
}

/** Company owner and carrier admin reporting shown below the original Company Dashboard. */
export default function CompanyOwnerReporting({ data }: { data: WorkspaceDataState }) {
  const router = useRouter();
  const [reportRange, setReportRange] = useState('month');
  const payablesHref = '/admin/invoices';

  const todayKey = new Date().toISOString().slice(0, 10);
  const [reportFrom, setReportFrom] = useState(() => `${todayKey.slice(0, 8)}01`);
  const [reportTo, setReportTo] = useState(todayKey);

  const [activityIdentity, setActivityIdentity] = useState('');
  const [activityLocation, setActivityLocation] = useState('');
  const [activityReference, setActivityReference] = useState('');

  const [paymentFeedbackMode, setPaymentFeedbackMode] = useState<FeedbackMode>('received');
  const [deliveryFeedbackMode, setDeliveryFeedbackMode] = useState<FeedbackMode>('given');
  const [feedbackSummary, setFeedbackSummary] = useState<FeedbackSummary>(emptyFeedback);
  const [watchlistSummary, setWatchlistSummary] = useState<WatchlistSummary>(emptyWatchlist);
  const [watchlistError, setWatchlistError] = useState('');

  useEffect(() => {
    if (!data.companyId) {
      setFeedbackSummary(emptyFeedback);
      return;
    }

    let cancelled = false;
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

    void Promise.all([
      supabase
        .from('reviews')
        .select('rating')
        .eq('company_id', data.companyId)
        .gte('created_at', since),
      supabase
        .from('reviews')
        .select('rating')
        .eq('reviewer_company_id', data.companyId)
        .gte('created_at', since),
    ]).then(([receivedResult, givenResult]) => {
      if (cancelled) return;

      const summarise = (rows: Array<{ rating: number | null }> | null | undefined) => {
        const ratings = (rows ?? [])
          .map((row) => Number(row.rating))
          .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
        const average = ratings.length
          ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
          : null;
        return { count: ratings.length, average };
      };

      setFeedbackSummary({
        received: receivedResult.error ? emptyFeedback.received : summarise(receivedResult.data),
        given: givenResult.error ? emptyFeedback.given : summarise(givenResult.data),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [data.companyId]);

  useEffect(() => {
    const companyId = data.companyId;
    if (!companyId) {
      setWatchlistSummary(emptyWatchlist);
      setWatchlistError('');
      return;
    }

    let cancelled = false;

    void supabase.auth.getSession().then(async ({ data: authData }) => {
      const token = authData.session?.access_token;
      if (!token) {
        if (!cancelled) setWatchlistError('Watchlist unavailable until the session is refreshed.');
        return;
      }

      const response = await fetch(
        '/api/settings/company-watchlist?companyId=' + encodeURIComponent(companyId),
        {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
        },
      );
      const payload = await response.json().catch(() => ({})) as {
        summary?: Partial<WatchlistSummary>;
        error?: string;
      };

      if (cancelled) return;
      if (!response.ok) {
        setWatchlistSummary(emptyWatchlist);
        setWatchlistError(payload.error || 'Supplier watchlist could not be loaded.');
        return;
      }

      setWatchlistError('');
      setWatchlistSummary({
        total: Number(payload.summary?.total ?? 0),
        fullyCompliant: Number(payload.summary?.fullyCompliant ?? 0),
        aboutToExpire: Number(payload.summary?.aboutToExpire ?? 0),
        updatesNeeded: Number(payload.summary?.updatesNeeded ?? 0),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [data.companyId]);

  const carrierExecutionJobs = useMemo(
    () => data.jobs.filter((job) => isCompanyExecutionJob(job, data.companyId)),
    [data.companyId, data.jobs],
  );

  const driverById = useMemo(
    () => new Map(data.drivers.map((driver) => [
      driver.id,
      driver.display_name ?? driver.email ?? 'Driver',
    ])),
    [data.drivers],
  );

  const metrics = useMemo(() => {
    const companyBids = data.bids.filter((bid) => bid.company_id === data.companyId);
    const awardedJobIds = new Set(carrierExecutionJobs.map((job) => job.id));

    const carrierInvoices = data.invoices.filter((invoice) => {
      if (invoice.supplier_company_id) return invoice.supplier_company_id === data.companyId;
      return Boolean(invoice.buyer_company_id)
        && invoice.buyer_company_id !== data.companyId
        && invoice.company_id === data.companyId;
    });

    const overdueInvoices = carrierInvoices.filter((invoice) =>
      toCanonicalInvoiceDisplayStatus(
        invoice.status,
        invoice.due_date,
        invoice.payment_status,
      ) === 'Overdue');

    const overdueExposure = overdueInvoices.reduce(
      (sum, invoice) => sum + Number(invoice.amount ?? invoice.net_amount ?? 0),
      0,
    );

    const wonValue = companyBids
      .filter((bid) => normalise(bid.status) === 'accepted' && awardedJobIds.has(bid.job_id))
      .reduce((sum, bid) => sum + Number(bid.bid_price_gbp ?? bid.amount ?? 0), 0);

    const submittedQuotes = companyBids.filter(
      (bid) => normalise(bid.status) === 'submitted',
    ).length;

    const expiringDocuments = data.driverDocuments
      .concat(data.vehicleDocuments)
      .filter((document) => {
        const days = daysUntil(document.expiry_date);
        return days !== null && days <= 30;
      }).length;

    return {
      companyBids,
      carrierInvoices,
      overdueInvoices,
      overdueExposure,
      wonValue,
      submittedQuotes,
      expiringDocuments,
    };
  }, [carrierExecutionJobs, data]);

  const reporting = useMemo(() => {
    const payables = data.invoices.filter((invoice) =>
      invoice.buyer_company_id === data.companyId
      && Boolean(invoice.supplier_company_id)
      && invoice.supplier_company_id !== data.companyId);

    const fromMs = new Date(`${reportFrom}T00:00:00`).getTime();
    const toMs = new Date(`${reportTo}T23:59:59.999`).getTime();

    const inReportRange = (value: string | null | undefined) => {
      if (!value) return false;
      const timestamp = new Date(value).getTime();
      return Number.isFinite(timestamp) && timestamp >= fromMs && timestamp <= toMs;
    };

    const reportPayables = payables.filter((invoice) =>
      inReportRange(invoice.invoice_date ?? invoice.created_at));

    const payableTotal = reportPayables.reduce(
      (sum, invoice) => sum + Number(invoice.amount ?? invoice.net_amount ?? 0),
      0,
    );

    const currentMonth = new Date();
    const monthlyPayables = payables.filter((invoice) => {
      const source = invoice.invoice_date ?? invoice.created_at;
      const date = source ? new Date(source) : null;
      return Boolean(date)
        && date!.getFullYear() === currentMonth.getFullYear()
        && date!.getMonth() === currentMonth.getMonth();
    });

    const monthlyPayableTotal = monthlyPayables.reduce(
      (sum, invoice) => sum + Number(invoice.amount ?? invoice.net_amount ?? 0),
      0,
    );

    const payableStates = payables.map((invoice) =>
      toCanonicalInvoiceDisplayStatus(
        invoice.status,
        invoice.due_date,
        invoice.payment_status,
      ));

    const paidPayables = payableStates.filter((state) => state === 'Paid').length;
    const overduePayables = payableStates.filter((state) => state === 'Overdue').length;
    const awaitingPayables = payableStates.filter(
      (state) => state !== 'Paid' && state !== 'Overdue',
    ).length;

    const completedJobs = carrierExecutionJobs.filter(
      (job) => classifyWorkspaceJobStage(job) === 'completed',
    );
    const completedWithoutException = completedJobs.filter(
      (job) => !isExceptionJob(job),
    ).length;
    const subcontracted = carrierExecutionJobs.filter(
      (job) => Boolean(job.assigned_company_id)
        && job.assigned_company_id !== data.companyId,
    ).length;
    const allocated = carrierExecutionJobs.filter(
      (job) => Boolean(job.assigned_driver_id),
    ).length;

    const carrierJobIds = new Set(carrierExecutionJobs.map((job) => job.id));
    const reportWonValue = metrics.companyBids
      .filter((bid) =>
        normalise(bid.status) === 'accepted'
        && carrierJobIds.has(bid.job_id)
        && inReportRange(bid.created_at))
      .reduce((sum, bid) => sum + Number(bid.bid_price_gbp ?? bid.amount ?? 0), 0);

    return {
      payables,
      reportPayables,
      payableTotal,
      monthlyPayableTotal,
      paidPayables,
      overduePayables,
      awaitingPayables,
      completedJobs,
      completedWithoutException,
      subcontracted,
      allocated,
      grossMargin: reportWonValue - payableTotal,
    };
  }, [
    carrierExecutionJobs,
    data.companyId,
    data.invoices,
    metrics.companyBids,
    reportFrom,
    reportTo,
  ]);

  const latestBookings = useMemo(() => {
    const identityQuery = normalise(activityIdentity);
    const locationQuery = normalise(activityLocation);
    const referenceQuery = normalise(activityReference);

    return [...carrierExecutionJobs]
      .filter((job) => {
        if (identityQuery) {
          const driver = job.assigned_driver_id
            ? driverById.get(job.assigned_driver_id) ?? ''
            : '';
          const identity = [
            driver,
            job.client_name,
            job.id,
            job.booking_reference,
            job.customer_reference,
          ].map(normalise).join(' ');
          if (!identity.includes(identityQuery)) return false;
        }

        if (locationQuery) {
          const location = [
            job.pickup_location,
            job.pickup_postcode,
            job.delivery_location,
            job.delivery_postcode,
          ].map(normalise).join(' ');
          if (!location.includes(locationQuery)) return false;
        }

        if (referenceQuery) {
          const reference = [
            job.id,
            job.booking_reference,
            job.customer_reference,
          ].map(normalise).join(' ');
          if (!reference.includes(referenceQuery)) return false;
        }

        return true;
      })
      .sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
  }, [
    activityIdentity,
    activityLocation,
    activityReference,
    carrierExecutionJobs,
    driverById,
  ]);

  const paymentPerformance = percentage(
    reporting.paidPayables,
    reporting.paidPayables + reporting.overduePayables,
  );
  const deliveryPerformance = percentage(
    reporting.completedWithoutException,
    reporting.completedJobs.length,
  );

  const paymentFeedback = feedbackSummary[paymentFeedbackMode];
  const deliveryFeedback = feedbackSummary[deliveryFeedbackMode];
  const jobsDataset = data.datasets.jobs;
  const invoicesDataset = data.datasets.invoices;
  const jobsUnavailable = jobsDataset.availability !== 'available';
  const jobsPartial = !jobsUnavailable && (jobsDataset.partialData || jobsDataset.limitedData);
  const invoicesUnavailable = invoicesDataset.availability !== 'available';
  const invoicesPartial = !invoicesUnavailable && (invoicesDataset.partialData || invoicesDataset.limitedData);
  const invoiceValue = (value: () => string | number) => metricValue(data, ['invoices'], value);
  const jobValue = (value: () => string | number) => metricValue(data, ['jobs'], value);
  const bookingRows: DashboardJob[] = latestBookings.map((job) => ({
    id: job.id,
    reference: companyJobReference(job),
    statusLabel: workspaceJobOperationalLabel(job),
    tone: tone(job),
    origin: job.pickup_location ?? job.pickup_postcode ?? 'Collection not supplied',
    destination: job.delivery_location ?? job.delivery_postcode ?? 'Delivery not supplied',
    collectionAt: job.pickup_datetime,
    driverName: job.assigned_driver_id ? driverById.get(job.assigned_driver_id) ?? 'Assigned' : 'Unallocated',
    etaAt: null,
    dropCount: null,
  }));
  const bookingById = new Map(latestBookings.map((job) => [job.id, job]));
  const bookingAction = (id: string) => {
    const job = bookingById.get(id);
    if (!job) return null;
    if (isUnallocatedJob(job)) return <Button size="sm" onClick={() => router.push(`/admin/fleet/assignments?job=${id}`)}>Allocate</Button>;
    const label = classifyWorkspaceJobStage(job) === 'completed' ? ((job.delivery_photos?.length ?? 0) > 0 ? 'POD' : 'Enter POD') : 'Track';
    return <Button size="sm" variant="secondary" onClick={() => router.push(`/admin/jobs/${id}`)}>{label}</Button>;
  };

  const selectReportRange = (value: string) => {
    setReportRange(value);
    const end = new Date();
    const start = new Date(end);

    if (value === 'month') start.setDate(1);
    if (value === '30') start.setDate(start.getDate() - 29);
    if (value === '90') start.setDate(start.getDate() - 89);

    if (value !== 'custom') {
      setReportFrom(start.toISOString().slice(0, 10));
      setReportTo(end.toISOString().slice(0, 10));
    }
  };

  const text = (value: unknown) => (value === null || value === undefined || value === '-' || value === '—' ? null : String(value));

  return (
    <div className="hercules-original-surface" data-hercules-company-owner-reporting>
      <PageContainer>
        {jobsUnavailable || jobsPartial ? (
          <p role="status" className="rounded-lg border bg-xd-warning/10 p-3 text-sm">
            {jobsUnavailable
              ? 'Job data unavailable. Carrier activity and allocation metrics are hidden until the jobs dataset is available.'
              : 'Job data is partial. Carrier activity and allocation metrics may be incomplete.'}
          </p>
        ) : null}
        {invoicesUnavailable || invoicesPartial ? (
          <p role="status" className="rounded-lg border bg-xd-warning/10 p-3 text-sm">
            {invoicesUnavailable
              ? 'Financial data unavailable. Accounts Payable and commercial totals are hidden until invoice data is available.'
              : 'Financial data is partial. Accounts Payable and commercial totals remain partial until complete invoice data is available.'}
          </p>
        ) : null}

        <Panel
          title="Reports & Statistics"
          description="Won work and sub-contract spend for the selected period"
          bodyClassName="space-y-3 p-4"
          actions={(
            <NativeSelect aria-label="Select report date range" value={reportRange} onChange={(event) => selectReportRange(event.target.value)}>
              <NativeSelectOption value="custom">Select Dates</NativeSelectOption>
              <NativeSelectOption value="month">This month</NativeSelectOption>
              <NativeSelectOption value="30">Last 30 days</NativeSelectOption>
              <NativeSelectOption value="90">Last 90 days</NativeSelectOption>
            </NativeSelect>
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Input className="w-auto min-w-0" aria-label="Report from date" type="date" value={reportFrom} max={reportTo}
              onChange={(event) => { setReportFrom(event.target.value); setReportRange('custom'); }} />
            <Button size="sm" variant="secondary" onClick={() => { setReportFrom(todayKey); setReportTo(todayKey); setReportRange('custom'); }}>Today</Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <KpiCard label="Gross Margin" icon={PoundSterling} tone="success" to="/admin/won-work" hint="Won work less recorded sub-contract spend"
              value={text(metricValue(data, ['bids', 'jobs', 'invoices'], () => money(reporting.grossMargin)))} />
            <KpiCard label="Sub-contract Spend" icon={FileClock} tone="warning" to={payablesHref}
              hint={text(invoiceValue(() => `${reporting.reportPayables.length} supplier invoice${reporting.reportPayables.length === 1 ? '' : 's'}`)) ?? undefined}
              value={text(invoiceValue(() => money(reporting.payableTotal)))} />
          </div>
        </Panel>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Accounts Payable">
            <RecordRows>
              <RecordRow title="Latest Invoices Received" detail="Supplier invoices visible to this company" trailing={invoiceValue(() => reporting.payables.length)} onOpen={() => router.push(payablesHref)} />
              <RecordRow title="Invoices due for Payment" detail="Recorded supplier invoices currently overdue" trailing={invoiceValue(() => reporting.overduePayables)} onOpen={() => router.push(payablesHref)} />
              <RecordRow title="Invoices Awaiting Payment" detail="Open supplier invoices not yet overdue" trailing={invoiceValue(() => reporting.awaitingPayables)} onOpen={() => router.push(payablesHref)} />
              <RecordRow title="Monthly Totals" detail="Supplier invoice total for the current month" trailing={invoiceValue(() => money(reporting.monthlyPayableTotal))} onOpen={() => router.push(payablesHref)} />
            </RecordRows>
          </Panel>
          <Panel title="Reports">
            <RecordRows>
              <RecordRow title="Bookings Received" detail="Carrier-awarded bookings in this workspace" trailing={jobValue(() => carrierExecutionJobs.length)} onOpen={() => router.push('/admin/diary')} />
              <RecordRow title="Bookings Sub-contracted" detail="Awarded work delegated to another company" trailing={jobValue(() => reporting.subcontracted)} onOpen={() => router.push('/admin/diary')} />
              <RecordRow title="Loads Allocated" detail="Carrier work with an allocated driver" trailing={jobValue(() => reporting.allocated)} onOpen={() => router.push('/admin/fleet/assignments')} />
              <RecordRow title="Return Journeys" detail="Open the published and available return capacity register" trailing="Open" onOpen={() => router.push('/admin/fleet/returns')} />
            </RecordRows>
          </Panel>
          <Panel title="Latest Bookings" description="Most recent carrier bookings"
            actions={<Button size="sm" variant="secondary" onClick={() => router.push('/admin/diary')}>View all</Button>}>
            <div className="flex flex-wrap gap-2 border-b p-4">
              <Input className="w-auto min-w-0" aria-label="Member, driver or ID" placeholder="Member / Driver / ID" value={activityIdentity} onChange={(event) => setActivityIdentity(event.target.value)} />
              <Input className="w-auto min-w-0" aria-label="Location" placeholder="Location" value={activityLocation} onChange={(event) => setActivityLocation(event.target.value)} />
              <Input className="w-auto min-w-0" aria-label="Load ID or reference" placeholder="Load ID / Ref" value={activityReference} onChange={(event) => setActivityReference(event.target.value)} />
              <Button size="sm" variant="secondary" onClick={() => { setActivityIdentity(''); setActivityLocation(''); setActivityReference(''); }}>Clear</Button>
            </div>
            <JobList jobs={bookingRows} onOpen={(id) => router.push(`/admin/jobs/${id}`)} trailing={(job) => bookingAction(job.id)}
              empty={jobsUnavailable ? 'Job data unavailable.' : 'No carrier bookings match these filters.'} />
          </Panel>
          <Panel title="Feedback in Last 90 Days" bodyClassName="space-y-5 p-4">
            {([
              ['Payment Performance', 'Payment feedback direction', paymentPerformance, paymentFeedback, paymentFeedbackMode, setPaymentFeedbackMode],
              ['Delivery Performance', 'Delivery feedback direction', deliveryPerformance, deliveryFeedback, deliveryFeedbackMode, setDeliveryFeedbackMode],
            ] as const).map(([label, direction, performance, feedback, mode, setMode]) => (
              <section key={label} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{label}</h3>
                  <NativeSelect aria-label={direction} value={mode} onChange={(event) => setMode(event.target.value as FeedbackMode)}>
                    <NativeSelectOption value="received">Received</NativeSelectOption>
                    <NativeSelectOption value="given">Given</NativeSelectOption>
                  </NativeSelect>
                </div>
                <p className="text-sm font-semibold">{performance == null ? 'Not enough records' : `${performance}%`}</p>
                {performance == null ? null : <ProgressBar value={performance} />}
                <p className="text-xs text-muted-foreground">
                  {feedback.count
                    ? `${feedback.count} feedback · ${feedback.average?.toFixed(1) ?? '—'} / 5 average`
                    : 'No verified feedback in this direction yet'}
                </p>
              </section>
            ))}
          </Panel>
          <Panel title="Compliance - Manage Your Suppliers" description={watchlistError || `${watchlistSummary.total} on the supplier watchlist`}
            actions={<Button size="sm" variant="secondary" onClick={() => router.push('/admin/marketplace/directory')}>Add Members to My Watchlist</Button>}>
            {watchlistError ? null : (
              <RecordRows>
                <RecordRow title="Fully Compliant" detail="suppliers" trailing={<StatusBadge tone="success">{watchlistSummary.fullyCompliant}</StatusBadge>} onOpen={() => router.push('/admin/marketplace/directory')} />
                <RecordRow title="About to Expire" detail="suppliers" trailing={<StatusBadge tone="warning">{watchlistSummary.aboutToExpire}</StatusBadge>} onOpen={() => router.push('/admin/marketplace/directory')} />
                <RecordRow title="Updates Needed" detail="suppliers" trailing={<StatusBadge tone="danger">{watchlistSummary.updatesNeeded}</StatusBadge>} onOpen={() => router.push('/admin/marketplace/directory')} />
              </RecordRows>
            )}
          </Panel>
        </div>
      </PageContainer>
    </div>
  );
}

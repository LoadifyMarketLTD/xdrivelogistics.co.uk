'use client';
import {Button} from '../components/workspace/hercules/original/components/ui/button';
import DataTable from '../components/workspace/hercules/original/components/data-table';
import StatusBadge from '../components/workspace/hercules/original/components/status-badge';
import EmptyState from '../components/workspace/hercules/original/components/workspace-empty-state';
import {tone as originalJobTone,place} from '../components/workspace/hercules/my-loads-detail-adapter';
import RouteCell from '../components/workspace/hercules/original/components/route-cell';
import ShipperDashboard from '../components/workspace/hercules/original/routes/_app/-components/dashboards/shipper';
import HerculesPanel from '../components/workspace/hercules/original/components/panel';
import PageContainer from '../components/workspace/hercules/original/components/page-container';
import PageHeader from '../components/workspace/hercules/original/components/page-header';
import {issuedDashboardInvoice,unsettledDashboardInvoice,overdueDashboardInvoice,issuedUnsettledGross,issuedNetMargin} from '../components/workspace/master5301InvoiceMetrics';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';

import {
  isCarrierPayableInvoice,
  isRevenueInvoice,
} from '../../lib/brokerFinance';
import {
  classifyWorkspaceJobStage,
  workspaceJobOperationalLabel,
  workspaceJobPresentationStatus,
} from '../../lib/jobs/workspaceJobStage';
import {
  useCompanyWorkspaceData,
  type WorkspaceDatasetState,
} from '../components/workspace/useCompanyWorkspaceData';
import {
  AlertBanner,

} from '../components/workspace/WorkspaceUI';

const when = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : 'TBC';

const metricState = <T,>(dataset: WorkspaceDatasetState<T>, value: number | string) => {
  if (dataset.availability !== 'available') return '—';
  if (dataset.partialData || dataset.limitedData) return 'Partial';
  return value;
};

const brokerLifecycleLabel = (job: Parameters<typeof workspaceJobPresentationStatus>[0]) => workspaceJobOperationalLabel(job);

const brokerJobPriority = (job: Parameters<typeof workspaceJobPresentationStatus>[0]) => {
  const stage = classifyWorkspaceJobStage(job);
  if (stage === 'in_progress') return 0;
  if (stage === 'awarded' || stage === 'allocated') return 1;
  if (stage === 'open') return 2;
  if (stage === 'completed') return 3;
  return 4;
};

export default function BrokerDashboardHome() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();

  const metrics = useMemo(() => {
    const submittedQuotes = data.bids.filter((bid) => bid.status === 'submitted');
    const openLoads = data.jobs.filter((job) => classifyWorkspaceJobStage(job) === 'open');
    const awaitingAward = openLoads.filter(
      (job) =>
        !job.awarded_carrier_company_id &&
        submittedQuotes.some((bid) => bid.job_id === job.id),
    );
    const activeJobs = data.jobs.filter((job) => classifyWorkspaceJobStage(job) === 'in_progress');
    const awardedJobs = data.jobs.filter((job) => {
      const stage = classifyWorkspaceJobStage(job);
      return stage === 'awarded' || stage === 'allocated';
    });

    const revenueInvoices = data.invoices.filter((invoice) =>
      isRevenueInvoice(invoice, data.companyId)&&issuedDashboardInvoice(invoice),
    );
    const carrierPayables = data.invoices.filter((invoice) =>
      isCarrierPayableInvoice(invoice, data.companyId)&&issuedDashboardInvoice(invoice),
    );
    const grossMargin = issuedNetMargin(revenueInvoices,carrierPayables);
    const outstandingRevenue = revenueInvoices.filter(unsettledDashboardInvoice);
    const overdueRevenue = outstandingRevenue.filter(overdueDashboardInvoice);

    const currentJobs = [...data.jobs]
      .sort((a, b) => {
        const priority = brokerJobPriority(a) - brokerJobPriority(b);
        if (priority !== 0) return priority;
        return String(b.updated_at ?? b.created_at ?? '').localeCompare(
          String(a.updated_at ?? a.created_at ?? ''),
        );
      })
      .slice(0, 8);

    return {
      submittedQuotes,
      openLoads,
      awaitingAward,
      activeJobs,
      awardedJobs,
      currentJobs,
      grossMargin,
      outstandingRevenue,
      outstandingRevenueValue: issuedUnsettledGross(outstandingRevenue),
      overdueRevenue,
    };
  }, [data]);

  const jobsDataset = data.datasets.jobs;
  const bidsDataset = data.datasets.bids;
  const invoicesDataset = data.datasets.invoices;
  const quoteDecisionUnavailable = jobsDataset.availability !== 'available' || bidsDataset.availability !== 'available';
  const quoteDecisionPartial = !quoteDecisionUnavailable && (
    jobsDataset.partialData || jobsDataset.limitedData || bidsDataset.partialData || bidsDataset.limitedData
  );
  const quoteDecisionMetric = quoteDecisionUnavailable
    ? '—'
    : quoteDecisionPartial
      ? 'Partial'
      : metrics.awaitingAward.length;
  const attentionUnavailable = [jobsDataset, bidsDataset, invoicesDataset].some(
    (dataset) => dataset.availability !== 'available',
  );
  const attentionPartial = !attentionUnavailable && [jobsDataset, bidsDataset, invoicesDataset].some(
    (dataset) => dataset.partialData || dataset.limitedData,
  );

  const attentionItems = [
    {
      label: 'Quotes awaiting decision',
      detail: 'Compare carrier quotes and award the customer load.',
      value: quoteDecisionMetric,
      route: '/broker/bids',
      show: metrics.awaitingAward.length > 0,
    },
    {
      label: 'Awarded work awaiting execution',
      detail: 'Carrier selected, waiting for driver allocation or start.',
      value: metricState(jobsDataset, metrics.awardedJobs.length),
      route: '/broker/jobs',
      show: metrics.awardedJobs.length > 0,
    },
    {
      label: 'Overdue customer invoices',
      detail: 'Customer receivables are past their due date.',
      value: metricState(invoicesDataset, metrics.overdueRevenue.length),
      route: '/broker/customer-invoices',
      show: metrics.overdueRevenue.length > 0,
    },
  ].filter((item) => item.show);

  const brokerRevenue = data.invoices.filter(invoice => isRevenueInvoice(invoice, data.companyId) && issuedDashboardInvoice(invoice));
  const openJob = (job: (typeof data.jobs)[number]) => {
    const stage = classifyWorkspaceJobStage(job);
    router.push(stage === 'open' ? '/broker/bids?job='+encodeURIComponent(job.id) : stage === 'completed' ? '/broker/pod-review?job='+encodeURIComponent(job.id) : '/broker/jobs?job='+encodeURIComponent(job.id));
  };
  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader eyebrow="Broker workspace" title="Broker Dashboard" description="Customer freight, carrier quotes, live shipments and margin." />
      {quoteDecisionUnavailable || quoteDecisionPartial ? <AlertBanner tone="warning">Quote decision data incomplete or unavailable. Exact award counts are hidden.</AlertBanner> : null}
      <ShipperDashboard broker data={data} quoteJobs={metrics.awaitingAward}
        quoteCount={quoteDecisionUnavailable?null:quoteDecisionPartial?'Partial':metrics.submittedQuotes.filter(bid=>metrics.awaitingAward.some(job=>job.id===bid.job_id)).length}
        financialValue={metricState(invoicesDataset,issuedNetMargin(brokerRevenue,[]))}
        financialHint="Issued customer invoices, net of VAT"
        marginValue={metricState(invoicesDataset,metrics.grossMargin)}
        onOpen={openJob}
        additional={<><div className="grid gap-4 xl:grid-cols-2">
<HerculesPanel
              title="Commercial & Finance"
              description="Broker-only financial visibility, kept separate from operational execution"
              actions={<Button size="sm" variant="secondary" onClick={() => router.push('/broker/finance')}>Open Finance</Button>}
              className="broker-owner-commercial"
            >
              <div className="broker-clean-commercial">
                <button type="button" onClick={() => router.push('/broker/customer-invoices')}>
                  <span>Awaiting customer payment</span>
                  <strong>{metricState(invoicesDataset, metrics.outstandingRevenue.length)}</strong>
                  <small>{invoicesDataset.availability !== 'available'
                    ? 'Unavailable'
                    : invoicesDataset.partialData || invoicesDataset.limitedData
                      ? 'Partial total'
                      : metrics.outstandingRevenueValue}</small>
                </button>
                <button type="button" onClick={() => router.push('/broker/carrier-costs')}>
                  <span>Carrier costs</span>
                  <strong>Open</strong>
                  <small>Review payable carrier invoices</small>
                </button>
                <button type="button" onClick={() => router.push('/broker/margins')}>
                  <span>Margin</span>
                  <strong>{metricState(invoicesDataset, metrics.grossMargin)}</strong>
                  <small>Customer revenue minus carrier cost</small>
                </button>
              </div>
            </HerculesPanel>
<HerculesPanel
              title="Reports"
              description="Direct routes to broker operational registers."
              className="broker-owner-reports-links"
            >
              <div className="broker-clean-footer-links">
              <button type="button" onClick={() => router.push('/broker/customers')}>Customers</button>
              <button type="button" onClick={() => router.push('/broker/carrier-network')}>Carrier Network</button>
              <button type="button" onClick={() => router.push('/broker/diary')}>Diary</button>
              <button type="button" onClick={() => router.push('/broker/messages')}>Messages</button>
              <button type="button" onClick={() => router.push('/broker/event-log')}>Event Log</button>
              <button type="button" onClick={() => router.push('/broker/disputes')}>Disputes</button>
              </div>
            </HerculesPanel>
<HerculesPanel
            title="Transport register"
            description="Same job lifecycle seen by Customer, Driver, Fleet and Broker"
            actions={<Button size="sm" variant="secondary" onClick={() => router.push('/broker/jobs')}>View all jobs</Button>}
            className="broker-owner-activity"

          >
              {metrics.currentJobs.length ? (
                <div className="broker-clean-table-wrap">
                  <DataTable
                    columns={[
                      { key: 'reference', header: 'Reference', cell: (job) => <><strong>XDL-{job.id.slice(0, 8).toUpperCase()}</strong><small>{job.customer_reference || 'No customer ref'}</small></> },
                      { key: 'customer', header: 'Customer', cell: (job) => job.client_name || 'Customer' },
                      { key: 'route', header: 'Route', cell: (job) => <RouteCell origin={place(job.pickup_location,job.pickup_postcode)} destination={place(job.delivery_location,job.delivery_postcode)}/> },
                      { key: 'pickup', header: 'Pickup', cell: (job) => when(job.pickup_datetime) },
                      { key: 'status', header: 'Status', cell: (job) => <StatusBadge tone={originalJobTone(job)}>{brokerLifecycleLabel(job)}</StatusBadge> },
                      { key: 'action', header: 'Action', align: 'right', cell: (job) => {
                        const stage = classifyWorkspaceJobStage(job);
                        const action = stage === 'in_progress' ? 'Track' : stage === 'completed' ? 'POD' : stage === 'open' ? 'Quotes' : 'View booking';
                        const route = action === 'Quotes' ? `/broker/bids?job=${job.id}` : action === 'POD' ? `/broker/pod-review?job=${job.id}` : `/broker/jobs?job=${job.id}`;
                        return <Button size="sm" variant="secondary" onClick={() => router.push(route)}>{action}</Button>;
                      } },
                    ]}
                    rows={metrics.currentJobs}
                    rowKey={(job) => job.id}
                  />
                </div>
              ) : jobsDataset.availability !== 'available' ? (
                <EmptyState
                  compact
                  title="Transport data unavailable"
                  description="Current transport cannot be confirmed until the jobs source is available."
                />
              ) : jobsDataset.partialData || jobsDataset.limitedData ? (
                <EmptyState
                  compact
                  title="Transport data is partial"
                  description="Some job information is unavailable, so this dashboard does not assume there is no transport work."
                />
              ) : (
                <EmptyState
                  compact
                  title="No transport yet"
                  description="Customer loads and awarded carrier work will appear here."
                />
              )}
          </HerculesPanel>
<HerculesPanel
            title="Needs your attention"
            description="Only items requiring a broker decision or intervention"
            actions={<Button size="sm" variant="secondary" onClick={() => router.push('/broker/action-centre')}>Action Centre</Button>}
            className="broker-owner-attention"
          >
            {attentionItems.length ? (
              <div className="broker-clean-attention">
                {attentionItems.map((item) => (
                  <button key={item.label} type="button" onClick={() => router.push(item.route)}>
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.detail}</small>
                    </span>
                    <b>{item.value}</b>
                  </button>
                ))}
              </div>
            ) : attentionUnavailable ? (
              <EmptyState
                compact
                title={quoteDecisionUnavailable ? 'Quote decision data unavailable' : 'Attention data unavailable'}
                description="The broker dashboard cannot confirm that there are no decisions or interventions until jobs, quotes and invoices are available."
              />
            ) : attentionPartial ? (
              <EmptyState
                compact
                title={quoteDecisionPartial ? 'Quote decision data is partial' : 'Attention data is partial'}
                description="The visible records are incomplete, so this dashboard does not claim that the attention queue is empty."
              />
            ) : (
              <EmptyState
                compact
                title="Nothing needs attention"
                description="There are no urgent broker decisions right now."
              />
            )}
          </HerculesPanel>
        </div></>}
      />
    </PageContainer>
  );
}
'use client';
import {Input} from '../components/workspace/hercules/original/components/ui/input';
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
import {unsettledDashboardInvoice,paidDashboardInvoice,overdueDashboardInvoice,issuedUnsettledGross} from '../components/workspace/master5301InvoiceMetrics';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { classifyWorkspaceJobStage, workspaceJobOperationalLabel } from '../../lib/jobs/workspaceJobStage';
import { supabase } from '../../lib/supabaseClient';
import {
  isCustomerVisibleWorkspaceInvoice,
  useCompanyWorkspaceData,
  type WorkspaceBid,
  type WorkspaceDatasetState,
  type WorkspaceJob,
} from '../components/workspace/useCompanyWorkspaceData';
import {
  AlertBanner,

} from '../components/workspace/WorkspaceUI';

type BuyerBookingOffer = {
  id: string;
  job_id: string;
  bid_id: string;
  buyer_company_id: string;
  carrier_company_id: string | null;
  bidder_driver_id: string | null;
  quoted_amount: number | null;
  currency: string | null;
  status: string;
  offered_at: string | null;
  responded_at: string | null;
  decline_reason: string | null;
};

const money = (value: number, currency = 'GBP') =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value);

const when = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Not set';

const vehicleLabel = (value: string | null | undefined) => {
  const normalized = String(value ?? '').trim();
  if (!normalized) return 'Vehicle not supplied';
  return normalized.replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

const metricState = <T,>(dataset: WorkspaceDatasetState<T>, value: number) => {
  if (dataset.availability !== 'available') return 'Unavailable';
  if (dataset.partialData || dataset.limitedData) return 'Partial';
  return value;
};

const customerLifecycleLabel = (job: WorkspaceJob) => workspaceJobOperationalLabel(job);

const customerJobPriority = (job: WorkspaceJob, pendingOffer: BuyerBookingOffer | undefined) => {
  if (pendingOffer) return 0;
  const stage = classifyWorkspaceJobStage(job);
  if (stage === 'in_progress') return 1;
  if (stage === 'allocated') return 2;
  if (stage === 'awarded') return 3;
  if (stage === 'open') return 4;
  if (stage === 'completed') return 5;
  return 6;
};

export default function CustomerDashboardHome() {
  const router = useRouter();
  const data = useCompanyWorkspaceData();
  const [bookingOffers, setBookingOffers] = useState<BuyerBookingOffer[]>([]);
  const [bookingOfferError, setBookingOfferError] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [referenceFilter, setReferenceFilter] = useState('');

  const loadBookingOffers = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) {
      setBookingOffers([]);
      setBookingOfferError('Carrier acceptance state is unavailable until the session is refreshed.');
      return;
    }
    const response = await fetch('/api/customer/booking-offers', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => ({})) as { offers?: BuyerBookingOffer[]; error?: string };
    if (!response.ok) {
      setBookingOffers([]);
      setBookingOfferError(payload.error ?? 'Carrier acceptance state could not be loaded.');
      return;
    }
    setBookingOffers(payload.offers ?? []);
    setBookingOfferError('');
  }, []);

  useEffect(() => { void loadBookingOffers(); }, [loadBookingOffers, data.jobs, data.bids]);

  const pendingOfferByJob = useMemo(
    () => new Map(bookingOffers.filter((offer) => offer.status === 'pending').map((offer) => [offer.job_id, offer])),
    [bookingOffers],
  );

  const bidById = useMemo(() => new Map(data.bids.map((bid) => [bid.id, bid])), [data.bids]);
  const acceptedBidByJob = useMemo(() => {
    const map = new Map<string, WorkspaceBid>();
    for (const bid of data.bids) {
      if (bid.status === 'accepted' && !map.has(bid.job_id)) map.set(bid.job_id, bid);
    }
    return map;
  }, [data.bids]);

  const customerInvoices = useMemo(
    () => data.invoices.filter((invoice) => isCustomerVisibleWorkspaceInvoice(invoice, data.companyId)),
    [data.companyId, data.invoices],
  );

  const invoiceByJob = useMemo(() => {
    const map = new Map<string, (typeof customerInvoices)[number]>();
    for (const invoice of customerInvoices) {
      if (invoice.job_id && !map.has(invoice.job_id)) map.set(invoice.job_id, invoice);
    }
    return map;
  }, [customerInvoices]);

  const carrierLabelForJob = useCallback((job: WorkspaceJob) => {
    const pending = pendingOfferByJob.get(job.id);
    const bid = pending ? bidById.get(pending.bid_id) : acceptedBidByJob.get(job.id);
    return bid?.companies?.name ?? (pending ? 'Carrier awaiting acceptance' : job.awarded_carrier_company_id ? 'Awarded carrier' : 'No carrier assigned');
  }, [acceptedBidByJob, bidById, pendingOfferByJob]);

  const metrics = useMemo(() => {
    const openLoads = data.jobs.filter(
      (job) => classifyWorkspaceJobStage(job) === 'open' && String(job.status).toLowerCase() !== 'draft',
    );
    const pendingAcceptance = bookingOffers.filter((offer) => offer.status === 'pending');
    const submittedQuotes = data.bids.filter(
      (bid) => bid.status === 'submitted' && !pendingOfferByJob.has(bid.job_id),
    );
    const activeDeliveries = data.jobs.filter((job) => classifyWorkspaceJobStage(job) === 'in_progress');
    const unpaidInvoices = customerInvoices.filter(unsettledDashboardInvoice);
    const delayed = activeDeliveries.filter((job) => {
      if (!job.delivery_datetime) return false;
      return new Date(job.delivery_datetime).getTime() < Date.now();
    });
    const completedWithPod = data.jobs.filter(
      (job) => classifyWorkspaceJobStage(job) === 'completed' && job.pod_generated === true,
    );
    const readyToInvoice = data.jobs.filter((job) => {
      const stage = classifyWorkspaceJobStage(job);
      return stage === 'completed' && job.pod_generated === true && !invoiceByJob.has(job.id);
    });
    const paidInvoices = customerInvoices.filter(paidDashboardInvoice);
    const overdueInvoices = unpaidInvoices.filter(overdueDashboardInvoice);
    const documentAlertJobs = data.jobs.filter((job) => {
      const stage = classifyWorkspaceJobStage(job);
      const podMissing = stage === 'completed' && job.pod_generated !== true;
      const deliveryEvidenceMissing = stage === 'completed' && job.has_delivery_evidence === false;
      const podRejected = String(job.broker_pod_review_status ?? '').trim().toLowerCase() === 'rejected';
      return podMissing || deliveryEvidenceMissing || podRejected;
    });

    const recentJobs = [...data.jobs]
      .sort((a, b) => {
        const priority = customerJobPriority(a, pendingOfferByJob.get(a.id)) - customerJobPriority(b, pendingOfferByJob.get(b.id));
        if (priority !== 0) return priority;
        return String(b.updated_at ?? b.created_at ?? '').localeCompare(String(a.updated_at ?? a.created_at ?? ''));
      });

    return {
      openLoads,
      pendingAcceptance,
      submittedQuotes,
      activeDeliveries,
      unpaidInvoices,
      delayed,
      completedWithPod,
      readyToInvoice,
      paidInvoices,
      overdueInvoices,
      documentAlertJobs,
      recentJobs,
      unpaidValue: issuedUnsettledGross(unpaidInvoices),
    };
  }, [bookingOffers, customerInvoices, data.bids, data.jobs, invoiceByJob, pendingOfferByJob]);

  const supplierPerformance = useMemo(() => {
    const byCompany = new Map<string, { name: string; bookings: number; completed: number; spend: number }>();
    for (const bid of data.bids) {
      if (bid.status !== 'accepted' || !bid.company_id) continue;
      const current = byCompany.get(bid.company_id) ?? {
        name: bid.companies?.name ?? 'Carrier member',
        bookings: 0,
        completed: 0,
        spend: 0,
      };
      current.bookings += 1;
      current.spend += Number(bid.bid_price_gbp ?? bid.amount ?? 0);
      const job = data.jobs.find((candidate) => candidate.id === bid.job_id);
      if (job && classifyWorkspaceJobStage(job) === 'completed') current.completed += 1;
      byCompany.set(bid.company_id, current);
    }
    return [...byCompany.values()]
      .sort((a, b) => b.bookings - a.bookings || b.spend - a.spend)
      .slice(0, 5);
  }, [data.bids, data.jobs]);
  const latestTransport = useMemo(() => {
    const memberNeedle = memberFilter.trim().toLowerCase();
    const locationNeedle = locationFilter.trim().toLowerCase();
    const referenceNeedle = referenceFilter.trim().toLowerCase();
    return metrics.recentJobs.filter((job) => {
      const carrier = carrierLabelForJob(job).toLowerCase();
      const memberHaystack = `${carrier} ${job.client_name ?? ''}`.toLowerCase();
      const locationHaystack = `${job.pickup_location ?? ''} ${job.pickup_postcode ?? ''} ${job.delivery_location ?? ''} ${job.delivery_postcode ?? ''}`.toLowerCase();
      const referenceHaystack = `${job.id} XDL-${job.id.slice(0, 8)} ${job.booking_reference ?? ''} ${job.customer_reference ?? ''}`.toLowerCase();
      return (!memberNeedle || memberHaystack.includes(memberNeedle))
        && (!locationNeedle || locationHaystack.includes(locationNeedle))
        && (!referenceNeedle || referenceHaystack.includes(referenceNeedle));
    }).slice(0, 10);
  }, [carrierLabelForJob, locationFilter, memberFilter, metrics.recentJobs, referenceFilter]);

  const jobsDataset = data.datasets.jobs;
  const bidsDataset = data.datasets.bids;
  const invoicesDataset = data.datasets.invoices;
  const attentionUnavailable = [jobsDataset, bidsDataset, invoicesDataset].some(
    (dataset) => dataset.availability !== 'available',
  );
  const attentionPartial = !attentionUnavailable && [jobsDataset, bidsDataset, invoicesDataset].some(
    (dataset) => dataset.partialData || dataset.limitedData,
  );

  const attentionItems = [
    {
      label: 'Awaiting carrier acceptance',
      detail: 'A booking offer has been sent and the carrier still needs to accept or decline.',
      count: metrics.pendingAcceptance.length,
      route: '/customer/quotes?status=pending_acceptance',
      tone: 'orange' as const,
      show: metrics.pendingAcceptance.length > 0,
    },
    {
      label: 'Quotes to Review',
      detail: 'Compare carrier offers and decide who should receive the booking offer.',
      count: metricState(bidsDataset, metrics.submittedQuotes.length),
      route: '/customer/quotes',
      tone: 'blue' as const,
      show: metrics.submittedQuotes.length > 0,
    },
    {
      label: 'Delivery exceptions',
      detail: 'Check deliveries that are past their recorded delivery time.',
      count: metricState(jobsDataset, metrics.delayed.length),
      route: '/customer/tracking',
      tone: 'red' as const,
      show: metrics.delayed.length > 0,
    },
    {
      label: 'POD / document alerts',
      detail: 'Review completed work with missing or rejected POD and delivery evidence.',
      count: metricState(jobsDataset, metrics.documentAlertJobs.length),
      route: '/customer/documents',
      tone: 'orange' as const,
      show: metrics.documentAlertJobs.length > 0,
    },
    {
      label: 'Outstanding Invoices',
      detail: 'Issued gross before credits; open register for balances.',
      count: invoicesDataset.availability !== 'available'
        ? 'Unavailable'
        : invoicesDataset.partialData || invoicesDataset.limitedData
          ? 'Partial'
          : metrics.unpaidValue,
      route: '/customer/invoices',
      tone: 'blue' as const,
      show: metrics.unpaidInvoices.length > 0,
    },
  ].filter((item) => item.show);

  const openJob = (job: WorkspaceJob) => {
    const pendingOffer = pendingOfferByJob.get(job.id);
    if (pendingOffer) {
      router.push('/customer/quotes?status=pending_acceptance');
      return;
    }
    const stage = classifyWorkspaceJobStage(job);
    if (stage === 'in_progress') {
      router.push(`/customer/tracking?job=${job.id}`);
      return;
    }
    if (stage === 'allocated' || stage === 'awarded') {
      router.push(`/customer/bookings?job=${job.id}`);
      return;
    }
    if (stage === 'completed') {
      router.push(`/customer/bookings?job=${job.id}`);
      return;
    }
    if (data.bids.some((bid) => bid.job_id === job.id && bid.status === 'submitted')) {
      router.push('/customer/quotes');
      return;
    }
    router.push(`/customer/jobs/${job.id}`);
  };

  return (
    <PageContainer className="hercules-original-surface">
      <PageHeader eyebrow="Customer workspace" title="Customer Dashboard" description="Your transport requests, quotes, shipments and invoices." />
      {bookingOfferError?<AlertBanner tone="warning">{bookingOfferError}</AlertBanner>:null}
      {invoicesDataset.availability!=='available'?<AlertBanner tone="warning">Financial data unavailable. Exact invoice totals are hidden.</AlertBanner>:invoicesDataset.partialData||invoicesDataset.limitedData?<AlertBanner tone="warning">Financial data is partial. Exact invoice totals are hidden.</AlertBanner>:null}
      <ShipperDashboard broker={false} data={data}
        quoteJobs={metrics.openLoads.filter(job=>metrics.submittedQuotes.some(bid=>bid.job_id===job.id))}
        quoteCount={bookingOfferError?null:metricState(bidsDataset,metrics.submittedQuotes.length)}
        financialValue={invoicesDataset.availability!=='available'?null:invoicesDataset.partialData||invoicesDataset.limitedData?'Partial':metrics.unpaidValue}
        financialHint="Issued gross invoices; open register for balances"
        onOpen={openJob}
        additional={<><div className="grid gap-4 xl:grid-cols-2">
<HerculesPanel title="Commercial & Documents" description="Customer-side closeout and finance controls.">
                {[
                  ['Ready to invoice', `${metrics.readyToInvoice.length} POD-complete booking(s)`, '/customer/invoices'],
                  ['Awaiting payment', invoicesDataset.availability !== 'available' ? 'Unavailable' : invoicesDataset.partialData || invoicesDataset.limitedData ? 'Partial' : `${metrics.unpaidInvoices.length} - ${metrics.unpaidValue}`, '/customer/invoices'],
                  ['Overdue invoices', invoicesDataset.availability !== 'available' ? 'Unavailable' : invoicesDataset.partialData || invoicesDataset.limitedData ? 'Partial' : `${metrics.overdueInvoices.length} overdue`, '/customer/invoices'],
                  ['Paid invoices', invoicesDataset.availability !== 'available' ? 'Unavailable' : invoicesDataset.partialData || invoicesDataset.limitedData ? 'Partial' : `${metrics.paidInvoices.length} paid`, '/customer/invoices'],
                  ['POD / document alerts', `${metrics.documentAlertJobs.length} requiring review`, '/customer/documents'],
                  ['Delivery exceptions', `${metrics.delayed.length} late / overdue`, '/customer/tracking'],
                ].map(([label, detail, href]) => (
                  <button key={label} type="button" onClick={() => router.push(href)} className="customer-owner-report-row">
                    <span><strong>{label}</strong><small>{detail}</small></span><span aria-hidden="true">-&gt;</span>
                  </button>
                ))}
              </HerculesPanel>
<HerculesPanel title="Reports" description="Direct routes to the operational registers behind this dashboard.">
                {[
                  ['All loads', `${data.jobs.length} recorded`, '/customer/loads'],
                  ['Bookings', `${data.jobs.filter((job) => ['awarded', 'allocated', 'in_progress', 'completed'].includes(classifyWorkspaceJobStage(job))).length} booking(s)`, '/customer/bookings'],
                  ['Diary', 'Open transport diary', '/customer/diary'],
                  ['Event log', 'Audit customer activity', '/customer/event-log'],
                  ['Updates', 'Operational notices and workspace updates', '/customer/updates'],
                ].map(([label, detail, href]) => (
                  <button key={label} type="button" onClick={() => router.push(href)} className="customer-owner-report-row">
                    <span><strong>{label}</strong><small>{detail}</small></span><span aria-hidden="true">-&gt;</span>
                  </button>
                ))}
              </HerculesPanel>
<HerculesPanel title="Needs your attention" description="Only actions that require a customer decision or review.">
              {attentionItems.length ? (
                <div className="customer-attention-list">
                  {attentionItems.map((item) => (
                    <button key={item.label} className="customer-attention-row" data-tone={item.tone} type="button" onClick={() => router.push(item.route)}>
                      <span className="customer-attention-row__copy"><strong>{item.label}</strong><span>{item.detail}</span></span>
                      <span className="customer-attention-row__count">{item.count}</span>
                    </button>
                  ))}
                </div>
              ) : attentionUnavailable ? (
                <EmptyState compact title="Attention data unavailable" description="The dashboard cannot confirm that there are no customer actions until loads, quotes and invoices are available." />
              ) : attentionPartial ? (
                <EmptyState compact title="Attention data is partial" description="The visible records are incomplete, so the dashboard does not claim that there are no customer actions." />
              ) : (
                <EmptyState compact title="Nothing needs attention" description="There are no urgent customer actions right now." />
              )}
            </HerculesPanel>
<HerculesPanel
              title="Transport register"
              description="Latest customer transport and the next operational action for each booking."
              actions={<Button size="sm" variant="secondary" onClick={() => router.push('/customer/loads')}>View all</Button>}

            >
              <div className="flex flex-wrap gap-2 border-b p-4">
                <Input className="w-auto min-w-0" aria-label="Carrier / member" placeholder="Carrier / Member" value={memberFilter} onChange={(event) => setMemberFilter(event.target.value)} />
                <Input className="w-auto min-w-0" aria-label="Location" placeholder="Location" value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)} />
                <Input className="w-auto min-w-0" aria-label="Load ID / Ref" placeholder="Load ID / Ref" value={referenceFilter} onChange={(event) => setReferenceFilter(event.target.value)} />
                <Button size="sm" variant="secondary" onClick={() => { setMemberFilter(''); setLocationFilter(''); setReferenceFilter(''); }}>Clear</Button>
              </div>
              <DataTable rows={latestTransport} rowKey={job=>job.id} emptyTitle={jobsDataset.availability!=="available"?"Transport data unavailable":"No transport matches these filters"} columns={[
                {key:"reference",header:"Load",cell:job=><><span className="block font-mono text-xs font-medium">XDL-{job.id.slice(0,8).toUpperCase()}</span><span className="block text-xs text-muted-foreground">{job.booking_reference??job.customer_reference??"Reference not recorded"}</span></>},
                {key:"route",header:"Route",cell:job=><><RouteCell origin={place(job.pickup_location,job.pickup_postcode)} destination={place(job.delivery_location,job.delivery_postcode)}/><span className="block text-xs text-muted-foreground">{vehicleLabel(job.vehicle_type)}</span></>},
                {key:"times",header:"Timing",cell:job=><><span className="block text-xs">Pickup: {when(job.pickup_datetime)}</span><span className="block text-xs">Deliver: {when(job.delivery_datetime)}</span></>},
                {key:"status",header:"Status",cell:job=>{const pendingOffer=pendingOfferByJob.get(job.id);return <><StatusBadge tone={pendingOffer?"warning":originalJobTone(job)}>{pendingOffer?"Awaiting Carrier Acceptance":customerLifecycleLabel(job)}</StatusBadge><span className="block text-xs">{carrierLabelForJob(job)}</span><span className="block text-xs text-muted-foreground">Last update: {when(job.updated_at)}</span></>}},
                {key:"closeout",header:"Documents & invoice",cell:job=>{const stage=classifyWorkspaceJobStage(job),invoice=invoiceByJob.get(job.id);const podLabel=job.pod_generated===true?"POD complete":stage==="completed"?"POD required":"POD pending";const invoiceLabel=invoice?(invoice.payment_status==="paid"||String(invoice.status).toLowerCase()==="paid"?"Invoice paid":"Invoice awaiting payment"):stage==="completed"&&job.pod_generated===true?"Ready to invoice":"Invoice not ready";return <><span className="block text-xs">{podLabel}</span><span className="block text-xs">{invoiceLabel}</span></>}},
                {key:"action",header:"Actions",cell:job=>{const pendingOffer=pendingOfferByJob.get(job.id),stage=classifyWorkspaceJobStage(job);const primaryLabel=pendingOffer?"Await Carrier":stage==="in_progress"?"Track":stage==="completed"?"POD":stage==="allocated"||stage==="awarded"?"View booking":data.bids.some(bid=>bid.job_id===job.id&&bid.status==="submitted")?"Review quotes":"Open";return <div className="flex flex-wrap gap-1"><Button size="sm" variant={stage==="in_progress"&&!pendingOffer?"default":"secondary"} onClick={()=>openJob(job)}>{primaryLabel}</Button>{(stage==="allocated"||stage==="awarded")&&!pendingOffer?<Button size="sm" variant="secondary" onClick={()=>router.push("/customer/tracking?job="+encodeURIComponent(job.id))}>Track</Button>:null}<Button size="sm" variant="secondary" onClick={()=>router.push("/customer/messages?jobId="+encodeURIComponent(job.id))}>Message</Button></div>}}
              ]}/>
            </HerculesPanel>
<HerculesPanel title="Supplier performance" description="Carrier activity derived from awarded XDrive bookings.">
                {supplierPerformance.length ? supplierPerformance.map((supplier) => (
                  <div key={supplier.name} className="customer-supplier-row">
                    <span><strong>{supplier.name}</strong><small>{supplier.completed} completed of {supplier.bookings} booking(s)</small></span>
                    <span><strong>{money(supplier.spend)}</strong><small>awarded value</small></span>
                  </div>
                )) : <EmptyState compact title="No awarded carrier history yet" description="Supplier performance appears after accepted bookings exist." />}
              </HerculesPanel>
<HerculesPanel title="News & Support" description="Workspace notices, help and operational guidance.">
                {[
                  ['Latest updates', 'Review operational notices and workspace changes.', '/customer/updates'],
                  ['Help & support', 'Open customer support and platform guidance.', '/customer/settings'],
                  ['Directory', 'Find transport members and business contacts.', '/customer/network'],
                ].map(([label, detail, href]) => (
                  <button key={label} type="button" onClick={() => router.push(href)} className="customer-owner-report-row">
                    <span><strong>{label}</strong><small>{detail}</small></span><span aria-hidden="true">-&gt;</span>
                  </button>
                ))}
              </HerculesPanel>
        </div><button type="button" className="hercules-role-action" onClick={()=>router.push('/customer/messages')}>Freight Messenger</button></>}
      />
    </PageContainer>
  );
}
'use client';
import './hercules/original/hercules-source-scoped.css';
import HerculesExchangeQuotes, { type ExchangeQuote } from './hercules/original/routes/_app/exchange-quotes';
import { Button } from './hercules/original/components/ui/button';
import { Input } from './hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from './hercules/original/components/ui/native-select';
import type { Tone } from './hercules/original/lib/status';
import { exchangeQuoteMetrics } from './hercules/exchange-register';
import { companyAdminBidAmount, companyAdminQuoteStage } from './companyAdminQuotePolicy';
import {
  type BidRow, type CompanyMarketplaceProps, type QuoteStateView, type QuoteTimeWindow,
  EMPTY_QUOTE_FILTERS, QUOTE_TIME_WINDOWS, bidAmount, bidStage, cxQuoteServiceLabel, cxSlotParts, money, routeLabel, when,
  useCompanyMarketplaceController,
} from './useCompanyMarketplaceController';
import MarketplaceOperationalDialogs from './MarketplaceOperationalDialogs';

const ACTIVE = ['submitted', 'viewed', 'shortlisted'];
const ARCHIVABLE = ['accepted', 'unsuccessful', 'withdrawn', 'expired'];
const ADMIN_TABS: { value: QuoteStateView; label: string }[] = [
  { value: 'submitted', label: 'Submitted' }, { value: 'awarded', label: 'Won work' }, { value: 'unsuccessful', label: 'Unsuccessful' },
  { value: 'archived', label: 'Archived' }, { value: 'all', label: 'All Sent' }, { value: 'lost', label: 'Lost' },
  { value: 'expired', label: 'Expired' }, { value: 'received', label: 'Received' },
];
const STAFF_TABS: { value: QuoteStateView; label: string }[] = [
  { value: 'submitted', label: 'Submitted' }, { value: 'unsuccessful', label: 'Unsuccessful' },
  { value: 'archived', label: 'Archived' }, { value: 'received', label: 'Received' },
];
const stageTone = (stage: string): Tone => stage === 'accepted' ? 'success' : ARCHIVABLE.includes(stage) ? 'danger' : ACTIVE.includes(stage) ? 'warning' : 'neutral';
const stageLabel = (stage: string) => stage.charAt(0).toUpperCase() + stage.slice(1).replace(/_/g, ' ');

function budgetDelta(bid: BidRow, amount: number | null) {
  const raw = bid.job?.budget_amount;
  const budget = raw == null || String(raw).trim() === '' ? null : Number(raw);
  if (amount === null || budget === null || !Number.isFinite(budget) || budget <= 0) return null;
  return (bid.currency || 'GBP') === (bid.job?.currency || 'GBP') ? (amount - budget) / budget * 100 : null;
}

/** Quotes sent by the active company, on the original Hercules Quotes page. */
export default function CompanyExchangeQuotes(props: CompanyMarketplaceProps = {}) {
  const controller = useCompanyMarketplaceController({ ...props, initialTab: 'bids' });
  const {
    hasSupabaseSession, companyAdmin, companyId, bids, total, loading, error, notice, generatedAt, working,
    quoteStateView, setQuoteStateView, quoteFilters, setQuoteFilters, setAppliedQuoteFilters, quoteSearch, setQuoteSearch, quoteBookedByOptions,
    visibleBids, expandedQuotes, setExpandedQuotes, allVisibleQuotesExpanded, toggleAllVisibleQuotes, withdrawQuote, updateQuoteLifecycle, loadListTab,
  } = controller;
  const stageOf = (bid: BidRow) => companyAdmin ? companyAdminQuoteStage(bid) : bidStage(bid);
  const amountOf = (bid: BidRow): number | null => {
    const value = companyAdmin ? companyAdminBidAmount(bid) : bidAmount(bid);
    return value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  };
  const byId = (id: string) => visibleBids.find(bid => bid.id === id);
  const toggle = (id: string) => setExpandedQuotes(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const summary = exchangeQuoteMetrics(bids, companyId, Boolean(generatedAt) && !loading && !error && total === bids.length);
  const place = (location?: string | null, postcode?: string | null) => ({ city: location || postcode || 'Not supplied', region: postcode || 'Not supplied' });
  const rows = visibleBids.map((bid): ExchangeQuote => {
    const stage = stageOf(bid);
    const amount = amountOf(bid);
    return {
      id: bid.id, reference: bid.job_id.slice(0, 8).toUpperCase(),
      origin: place(bid.job?.pickup_location, bid.job?.pickup_postcode), destination: place(bid.job?.delivery_location, bid.job?.delivery_postcode),
      postedBy: bid.job?.posterName || 'Marketplace member', submittedAt: bid.created_at, submittedLabel: when(bid.created_at),
      amount, amountLabel: money(amount, bid.currency || 'GBP'), budgetDelta: budgetDelta(bid, amount),
      statusLabel: stageLabel(stage), tone: stageTone(stage), statusHref: stage === 'accepted' ? '/admin/won-work' : null,
    };
  });

  const rowActions = (id: string) => {
    const bid = byId(id);
    if (!bid) return null;
    const stage = stageOf(bid);
    const canCancel = ACTIVE.includes(stage) && (!companyAdmin || (bid.company_id === companyId && bid.status === 'submitted'));
    const expanded = expandedQuotes.has(id);
    return <>
      <Button size="sm" variant="ghost" aria-expanded={expanded} aria-label={expanded ? 'Collapse quote' : 'Expand quote'} onClick={() => toggle(id)}>{expanded ? 'Hide' : 'Details'}</Button>
      {canCancel ? <Button size="sm" variant="ghost" disabled={working} onClick={() => void withdrawQuote(id)}>Cancel Quote</Button> : null}
      {ARCHIVABLE.includes(stage) ? <Button size="sm" variant="ghost" disabled={working} onClick={() => void updateQuoteLifecycle(id, 'archive_bidder')}>Archive</Button> : null}
      {stage === 'archived' ? <Button size="sm" variant="ghost" disabled={working} onClick={() => void updateQuoteLifecycle(id, 'unarchive_bidder')}>Restore</Button> : null}
    </>;
  };

  const details = (id: string) => {
    const bid = byId(id);
    if (!bid || !expandedQuotes.has(id)) return null;
    const job = bid.job;
    const pickup = cxSlotParts(job?.pickup_datetime, job?.pickup_time_slot);
    const delivery = cxSlotParts(job?.delivery_datetime, job?.delivery_time_slot || (!job?.delivery_datetime ? 'ASAP' : null));
    const dimensions = [job?.length_cm, job?.width_cm, job?.height_cm];
    const facts: [string, React.ReactNode][] = [
      ['Collection', <>{pickup.primary} {pickup.meta}</>],
      ['Delivery', <>{delivery.primary} {delivery.meta}</>],
      ['Service', cxQuoteServiceLabel(job)],
      ['Posted at', when(job?.exchange_posted_at || bid.created_at)],
      ['Vehicle', job?.requested_vehicle_label || job?.vehicle_type?.replace(/_/g, ' ') || 'Not supplied'],
      ['Weight', Number(job?.weight_kg) > 0 ? `${Number(job?.weight_kg)} kg` : 'Not supplied'],
      ['Packaging', job?.pallets ? `${job.pallets} pallet${job.pallets === 1 ? '' : 's'}` : job?.requested_cargo_label || job?.cargo_type?.replace(/_/g, ' ') || 'Not supplied'],
      ['Dimensions', dimensions.every(v => Number(v) > 0) ? `${dimensions.map(Number).join(' x ')} cm` : 'Not supplied'],
      ['Member', [job?.posterName || 'Marketplace member', job?.posterMemberCode].filter(Boolean).join(' · ')],
      ['Phone', job?.posterPhone ? <a href={`tel:${job.posterPhone.replace(/\s+/g, '')}`}>{job.posterPhone}</a> : 'Not supplied'],
      ['Load notes', [job?.load_details, job?.special_requirements].filter(Boolean).join(' / ') || 'Not supplied'],
    ];
    return <div className="space-y-3 p-3" aria-label={`Quote details for ${routeLabel(job?.pickup_location, job?.pickup_postcode)} to ${routeLabel(job?.delivery_location, job?.delivery_postcode)}`}>
      <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
        {facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}
      </dl>
      <Button size="sm" variant="outline" onClick={() => window.location.assign(`/admin/marketplace/directory?member=${encodeURIComponent(job?.posterMemberCode || job?.posterName || '')}`)}>View Details</Button>
    </div>;
  };

  const windowField = (key: 'pickupWithin' | 'deliveryWithin', label: string) => <label className="text-sm">{label}
    <NativeSelect size="sm" value={quoteFilters[key]} onChange={event => { const value = event.target.value as QuoteTimeWindow; setQuoteFilters(current => ({ ...current, [key]: value })); }}>
      {QUOTE_TIME_WINDOWS.map(option => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
    </NativeSelect>
  </label>;

  return <>
    <div className="hercules-original-surface" data-hercules-exchange-quotes>
      {error ? <p role="alert" className="rounded-lg border p-3 text-sm text-xd-danger">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg border p-3 text-sm">{notice}</p> : null}
      {!companyId && hasSupabaseSession ? <p role="status" className="rounded-lg border p-3 text-sm">Resolving your active company workspace…</p> : null}
      <HerculesExchangeQuotes
        rows={rows}
        metrics={summary && { ...summary, wonValue: summary.total ? money(summary.total.amount, summary.total.currency) : undefined }}
        loading={loading} available={Boolean(generatedAt) && !error}
        empty={error || !generatedAt ? 'Refresh to retry the connection.' : quoteStateView === 'received' ? 'Quotes received on your own loads are managed in Received Quotes.' : bids.length ? 'No quotes match the current state and search filters.' : 'No marketplace quotes have been submitted by this company.'}
        tab={quoteStateView} tabs={companyAdmin ? ADMIN_TABS : STAFF_TABS}
        onTab={next => { if (companyAdmin && next === 'received' && !props.fixtureData) { window.location.assign('/admin/bids'); return; } setQuoteStateView(next); }}
        search={quoteSearch} onSearch={setQuoteSearch}
        actions={<>
          <Button variant="outline" disabled={!visibleBids.length} onClick={toggleAllVisibleQuotes}>{allVisibleQuotesExpanded ? 'Collapse All Entries' : 'Expand All Entries'}</Button>
          <Button variant="outline" disabled={loading} onClick={() => void loadListTab('bids')}>Refresh</Button>
        </>}
        advanced={<details className="border-b px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">Advanced filters</summary>
          <div className="flex flex-wrap items-end gap-3 pt-3">
            {windowField('pickupWithin', 'Pickup Time Within:')}
            {windowField('deliveryWithin', 'Delivery Time Within:')}
            <label className="text-sm">Load ID / Ref<Input value={quoteFilters.loadRef} placeholder="Load ID / ref" onChange={event => { const value = event.target.value; setQuoteFilters(current => ({ ...current, loadRef: value })); }} /></label>
            <label className="text-sm">Booked by:
              <NativeSelect size="sm" value={quoteFilters.bookedBy} onChange={event => { const value = event.target.value; setQuoteFilters(current => ({ ...current, bookedBy: value })); }}>
                <NativeSelectOption value="">Any</NativeSelectOption>
                {quoteBookedByOptions.map(name => <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>)}
              </NativeSelect>
            </label>
            <Button size="sm" onClick={() => setAppliedQuoteFilters(quoteFilters)}>Search</Button>
            <Button size="sm" variant="outline" onClick={() => { setQuoteFilters(EMPTY_QUOTE_FILTERS); setAppliedQuoteFilters(EMPTY_QUOTE_FILTERS); setQuoteSearch(''); }}>Clear</Button>
          </div>
        </details>}
        onOpen={toggle} rowActions={rowActions} details={details}
      />
    </div>
    <MarketplaceOperationalDialogs controller={controller} />
  </>;
}

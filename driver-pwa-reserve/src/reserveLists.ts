import type { LiveJob } from './liveApi';

export type ReserveTab = 'Loads' | 'Quotes' | 'Bookings';
export type QuoteSection = 'Submitted' | 'Unsuccessful' | 'Awarded' | 'History';
export type ReserveCounts = { total: number; open: number; unquoted: number; quoted: number; historyOnly: number; booked: number; offers: number };

const withdrawn = (j:LiveJob) => j.bidStatus === 'withdrawn' || j.quoteOutcome === 'CANCELLED';
const hasActiveQuote = (j:LiveJob) => j.quote != null && !withdrawn(j);
const transportState = (j:LiveJob) => (j.quoteTransportStatus || j.backendStatus || '').toLowerCase();
export const soldTransport = (j:LiveJob) => ['awarded','assigned','allocated','accepted','on_my_way','on_site_pickup','loaded','collected','in_transit','on_site_delivery','delivered','completed','invoiced','paid','sold'].includes(transportState(j));
const terminalTransport = (j:LiveJob) => soldTransport(j) || ['cancelled','canceled','expired'].includes(transportState(j));
export const wonQuote = (j:LiveJob) => !withdrawn(j) && !['rejected','declined','unsuccessful','lost','expired','cancelled','canceled'].includes(j.bidStatus||'') && (j.quoteOutcome === 'AWARDED' || ['accepted','awarded'].includes(j.bidStatus || ''));
export const unsuccessfulQuote = (j:LiveJob) => !wonQuote(j) && (withdrawn(j) || j.quoteOutcome === 'UNSUCCESSFUL' || ['rejected','unsuccessful','declined','expired','lost','cancelled','canceled'].includes(j.bidStatus || '') || (j.bidStatus==='submitted' && terminalTransport(j)));
export const canCancelQuote = (j:LiveJob) => j.personalBid === true && Boolean(j.bidId) && j.bidStatus === 'submitted' && j.status==='OPEN' && j.marketplaceListed===true && !terminalTransport(j) && !wonQuote(j) && !unsuccessfulQuote(j);

export function reserveCounts(jobs: LiveJob[]): ReserveCounts {
  return {
    total: jobs.length,
    open: jobs.filter(j => j.status === 'OPEN' && j.marketplaceListed === true).length,
    unquoted: jobs.filter(j => j.status === 'OPEN' && j.marketplaceListed === true && !hasActiveQuote(j)).length,
    quoted: jobs.filter(j => j.status === 'OPEN' && j.marketplaceListed === true && hasActiveQuote(j)).length,
    historyOnly: jobs.filter(j => j.status === 'OPEN' && j.marketplaceListed !== true).length,
    booked: jobs.filter(j => j.status !== 'OPEN' && j.quoteOutcome !== 'CANCELLED').length,
    offers: jobs.filter(j => Boolean(j.acceptanceRequired && j.offerId)).length,
  };
}

export function reserveJobs(jobs:LiveJob[], tab:ReserveTab, search='', vehicle='All', quoteSection:QuoteSection='Submitted'):LiveJob[] {
  const needle=search.trim().toLocaleLowerCase();
  return jobs.filter(j=>tab==='Loads'
    // Loads is the authenticated driver's unquoted opportunity list.
    // A submitted own quote belongs in Quotes, while other drivers still see the load.
    // Withdrawn quotes re-enter Loads only when the marketplace job remains open.
    ? j.status==='OPEN' && j.marketplaceListed===true && !hasActiveQuote(j)
    : tab==='Quotes'
      ? j.personalBid===true && j.quote!=null && ((quoteSection==='History'||quoteSection==='Unsuccessful')
          ? unsuccessfulQuote(j)
          : quoteSection==='Awarded'
            ? wonQuote(j)
            : wonQuote(j)||(j.bidStatus==='submitted'&&!unsuccessfulQuote(j)))
      : (Boolean(j.acceptanceRequired && j.offerId) || j.status!=='OPEN')
        && (j.quoteOutcome!=='CANCELLED' || Boolean(j.acceptanceRequired && j.offerId))
  ).filter(j=>vehicle==='All'||j.vehicle===vehicle
  ).filter(j=>!needle||[j.from,j.to,j.company,j.vehicle,j.id]
    .filter(Boolean).join(' ').toLocaleLowerCase().includes(needle));
}

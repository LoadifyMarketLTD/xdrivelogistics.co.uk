'use client';


import HerculesQuoteRegister, {QuoteDetailGrid, QuoteInfo, type QuoteRegisterRow} from '../../components/workspace/hercules/quote-register';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { supabase, isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthAccessToken } from '../../../lib/routeAuthCookie';
import { fetchAllBookingOfferPages } from '../../../lib/bookingOfferPages';
import { MemberIdentityLink } from '../../components/workspace/MemberProfile';
import { canonicalQuoteStage, isTerminalQuoteStage, quoteStageLabel } from '../../../lib/quotes/canonicalQuote';
import { useVisibleRefresh } from '../../components/workspace/useVisibleRefresh';

import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import {ownerJobAddress} from '../_components/job-address';
import { ownerQuoteMatches, ownerQuoteStage, OWNER_QUOTE_SCOPES, type OwnerQuoteScope } from '../_components/ownerQuoteRegister';

type QuoteDirection = 'outgoing' | 'incoming';
type TabId = 'submitted' | 'awarded';
type SubmittedQuoteView = 'active' | 'history' | 'all';
type TimeWindow = 'any' | '2' | '4' | '8' | '24';
type DetailAccess = 'marketplace' | 'assigned' | 'own' | 'protected';

type BidRow = {
  id: string;
  job_id: string;
  company_id: string | null;
  bidder_user_id: string | null;
  bid_price_gbp: number | null;
  amount: number | null;
  currency: string;
  message: string | null;
  status: string;
  viewed_at: string | null;
  shortlisted_at: string | null;
  poster_archived_at: string | null;
  bidder_archived_at: string | null;
  created_at: string;
  updated_at: string | null;
  direction: QuoteDirection;
};

type FullJob = {
  id: string;
  company_id: string | null;
  assigned_driver_id: string | null;
  pickup_location: string | null;
  pickup_postcode: string | null;
  delivery_location: string | null;
  delivery_postcode: string | null;
  pickup_datetime: string | null;
  delivery_datetime: string | null;
  job_distance_miles: number | null;
  job_distance_minutes: number | null;
  vehicle_type: string | null;
  budget_amount: number | null;
  status: string;
  current_status: string | null;
  exchange_posted_at: string | null;
  service_mode: string | null;
  direct_delivery_required: boolean | null;
  customer_reference: string | null;
  booking_reference: string | null;
  companies: { name: string } | null;
};

type MarketplaceQuoteLoad = {
  id: string;
  company_id: string;
  pickup_area: string;
  pickup_datetime: string | null;
  delivery_area: string;
  delivery_datetime: string | null;
  vehicle_type: string | null;
  requested_vehicle_type: string | null;
  requested_vehicle_label: string | null;
  status: string | null;
  exchange_posted_at: string | null;
  service_mode: string | null;
  direct_delivery_required: boolean | null;
  budget_amount: number | null;
  currency: string;
  distance_miles: number | null;
  distance_minutes: number | null;
  distance_to_pickup_miles: number | null;
  pickup_eta_minutes: number | null;
  weight_kg?: number | null;
  pallets?: number | null;
  packaging?: string | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  payment_terms?: string | null;
  public_quote_notes?: string | null;
  member: {
    companyId: string;
    name: string;
    memberId: string | null;
    phone: string | null;
    postedBy: string | null;
  };
};

type QuoteView = {
  access: DetailAccess;
  pickup: string;
  delivery: string;
  pickupDatetime: string | null;
  deliveryDatetime: string | null;
  vehicle: string | null;
  service: string | null;
  jobStatus: string | null;
  postedAt: string | null;
  budget: number | null;
  currency: string;
  postingCompanyId: string | null;
  postingCompanyName: string;
  postingMemberId: string | null;
  postingPhone: string | null;
  postedBy: string | null;
  customerReference: string | null;
  bookingReference: string | null;
  distanceToPickupMiles: number | null;
  pickupEtaMinutes: number | null;
  jobDistanceMiles: number | null;
  jobDistanceMinutes: number | null;
  freightDetails?: { weightKg: number | null; pallets: number | null; packaging: string | null; lengthCm: number | null; widthCm: number | null; heightCm: number | null; paymentTerms: string | null; publicNotes: string | null };
};

type FilterState = { pickupWithin: TimeWindow; deliveryWithin: TimeWindow; loadRef: string; bookedBy: string };

const TIME_WINDOWS: Array<{ value: TimeWindow; label: string }> = [
  { value: 'any', label: 'Any' }, { value: '2', label: '2 hours' }, { value: '4', label: '4 hours' },
  { value: '8', label: '8 hours' }, { value: '24', label: '24 hours' },
];
const EMPTY_FILTERS: FilterState = { pickupWithin: 'any', deliveryWithin: 'any', loadRef: '', bookedBy: '' };

function money(value: number | null, currency = 'GBP') {
  return value == null || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value);
}
function withinWindow(value: string | null, window: TimeWindow) {
  if (window === 'any') return true;
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return false;
  return timestamp >= Date.now() && timestamp <= Date.now() + Number(window) * 60 * 60 * 1000;
}
function quoteBucket(bid: BidRow): TabId {
  const stage = canonicalQuoteStage(bid, bid.direction === 'incoming' ? 'poster' : 'bidder');
  return stage === 'accepted' ? 'awarded' : 'submitted';
}
function normaliseCompany(value: unknown): { name: string } | null {
  if (Array.isArray(value)) return (value[0] as { name?: string | null } | undefined)?.name ? { name: String((value[0] as { name: string }).name) } : null;
  if (value && typeof value === 'object' && 'name' in value && typeof (value as { name?: unknown }).name === 'string') return { name: (value as { name: string }).name };
  return null;
}
function fullJobFromRow(value: unknown): FullJob | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Omit<FullJob, 'companies'> & { companies?: unknown };
  return { ...row, companies: normaliseCompany(row.companies) } as FullJob;
}
function cxWhen(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const day = date.toLocaleDateString('en-GB');
  return `${time} ${day}`;
}
function cxShortWhen(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short', hour12: false });
}
function cxSlotParts(value: string | null | undefined) {
  if (!value) return { primary: '—', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: '—', meta: '' };
  return {
    primary: date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
    meta: date.toLocaleDateString('en-GB'),
  };
}
function serviceLabel(service: string | null, direct: boolean | null) {
  if (direct === true) return 'Deliver Direct';
  const value = String(service ?? '').trim().toLowerCase().replace(/_/g, ' ');
  if (!value) return 'Marketplace Load';
  if (value.includes('same day') && value.includes('timed') && !/non[- ]*timed|untimed/.test(value)) return 'Same Day - Timed';
  if (value.includes('same day')) return 'Same Day - Non Timed';
  if (value.includes('next day') && value.includes('timed') && !/non[- ]*timed|untimed/.test(value)) return 'Next Day - Timed';
  if (value.includes('next day')) return 'Next Day - Non Timed';
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function MyQuotesPage() {
  const router = useRouter();
  const params=useSearchParams();
  const { user } = useAuth();
  const ownerWeb=resolveWorkspaceRole(user)==='owner_driver';
  const [ownerScope,setOwnerScope]=useState<OwnerQuoteScope>('submitted');
  useEffect(()=>{if(ownerWeb&&params.get('scope')==='received')setOwnerScope('received');},[ownerWeb,params]);
  const userId = user?.id ?? null;
  const companyId = user?.companyId ?? null;
  const canViewCompanyReceivedQuotes = Boolean(user && ['owner','admin','dispatcher'].includes(String(user.membershipRole??'').toLowerCase()));
  const driverId = typeof user?.driverId === 'string' ? user.driverId.trim() : '';
  const [bids, setBids] = useState<BidRow[]>([]);
  const [marketplaceByJob, setMarketplaceByJob] = useState<Record<string, MarketplaceQuoteLoad>>({});
  const [assignedJobsById, setAssignedJobsById] = useState<Record<string, FullJob>>({});
  const [ownJobsById, setOwnJobsById] = useState<Record<string, FullJob>>({});
  const [companyNames, setCompanyNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Keep the approved Submitted / Awarded split; completed and unsuccessful quotes
  // remain visible within Submitted, including received quotes awaiting award.
  const [activeTab, setActiveTab] = useState<TabId>('submitted');
  const [quoteScope, setQuoteScope] = useState<'total' | 'submitted' | 'awarded' | 'received'>('submitted');
  const [submittedView, setSubmittedView] = useState<SubmittedQuoteView>('active');
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [selected, setSelected] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(25);

  const refreshInFlightRef = useRef(false);
  const pendingWithdrawalsRef = useRef<Set<string>>(new Set());
  const [pendingWithdrawals, setPendingWithdrawals] = useState<Set<string>>(new Set());
  const [pendingOfferBidIds,setPendingOfferBidIds] = useState<Set<string>>(new Set());
  const [offersVerified, setOffersVerified] = useState(false);

  const fetchBids = useCallback(async ({ background = false }: { background?: boolean } = {}) => {
    if (!isSupabaseConfigured || !userId) { setLoading(false); return; }
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    if (!background) setLoading(true);
    // Fail closed on withdrawing a quote while booking-offer state refreshes.
    setOffersVerified(false);
    setError('');

    const bidSelect = 'id, job_id, company_id, bidder_user_id, bid_price_gbp, amount, currency, message, status, viewed_at, shortlisted_at, poster_archived_at, bidder_archived_at, created_at, updated_at';
    const outgoingRows: Array<Omit<BidRow, 'direction'>> = [];
    let outgoingError = false;
    for (let page = 0; page <= 10000; page++) {
      const start = page * 150;
      const result = await supabase
        .from('job_bids')
        .select(bidSelect)
        .or(driverId ? `bidder_user_id.eq.${userId},bidder_driver_id.eq.${driverId}` : `bidder_user_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(start, start + 149);
      if (result.error) { outgoingError = true; break; }
      const rows = (result.data ?? []) as Array<Omit<BidRow, 'direction'>>;
      outgoingRows.push(...rows);
      if (rows.length < 150) break;
    }

    if (outgoingError) {
      setError('Your submitted quotes could not be loaded. Please refresh and try again.');
      if (!background) setBids([]);
      refreshInFlightRef.current = false;
      setLoading(false);
      return;
    }

    const outgoing = outgoingRows.map((bid) => ({ ...bid, direction: 'outgoing' as const }));
    const outgoingJobIds = [...new Set(outgoing.map((bid) => bid.job_id))];

    const fullJobSelect = 'id, company_id, assigned_driver_id, pickup_location, pickup_postcode, delivery_location, delivery_postcode, pickup_datetime, delivery_datetime, job_distance_miles, job_distance_minutes, vehicle_type, budget_amount, status, current_status, exchange_posted_at, service_mode, direct_delivery_required, customer_reference, booking_reference, companies:companies!jobs_company_id_fkey(name)';

    let ownJobs: FullJob[] = [];
    if (companyId && canViewCompanyReceivedQuotes) {
      const ownJobsRes = await supabase
        .from('jobs')
        .select(fullJobSelect)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(250);
      if (!ownJobsRes.error) ownJobs = (ownJobsRes.data ?? []).map(fullJobFromRow).filter((row): row is FullJob => Boolean(row));
      else setError('Your submitted quotes loaded, but company-owned quote records are temporarily unavailable.');
    }

    const ownJobIds = ownJobs.map((job) => job.id);
    let incoming: BidRow[] = [];
    if (ownJobIds.length) {
      const incomingRes = await supabase
        .from('job_bids')
        .select(bidSelect)
        .in('job_id', ownJobIds)
        .neq('bidder_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(150);
      if (!incomingRes.error) incoming = ((incomingRes.data ?? []) as Array<Omit<BidRow, 'direction'>>).map((bid) => ({ ...bid, direction: 'incoming' as const }));
      else setError('Your submitted quotes loaded, but received quotes are temporarily unavailable.');
    }

    let assignedJobs: FullJob[] = [];
    if (driverId && outgoingJobIds.length) {
      const assignedRes = await supabase
        .from('jobs')
        .select(fullJobSelect)
        .eq('assigned_driver_id', driverId)
        .in('id', outgoingJobIds);
      if (!assignedRes.error) assignedJobs = (assignedRes.data ?? []).map(fullJobFromRow).filter((row): row is FullJob => Boolean(row));
    }

    const marketplaceMap: Record<string, MarketplaceQuoteLoad> = {};
    try {
      const token = readRouteAuthAccessToken();
      if (token && outgoingJobIds.length) {
        const response = await fetch('/api/driver/marketplace/loads?view=quote_history', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (response.ok) {
          const payload = await response.json().catch(() => ({})) as { loads?: MarketplaceQuoteLoad[] };
          for (const load of payload.loads ?? []) if (outgoingJobIds.includes(load.id)) marketplaceMap[load.id] = load;
        }
      }
    } catch {
      // Quote history remains usable; closed pre-award rows simply stay protected.
    }

    const allRows = [...outgoing, ...incoming];
    const businessCompanyIds = [...new Set(allRows.map((bid) => bid.company_id).filter((id): id is string => Boolean(id)))];
    const nameMap: Record<string, string> = {};
    if (businessCompanyIds.length) {
      const companiesRes = await supabase.from('companies').select('id, name').in('id', businessCompanyIds);
      if (!companiesRes.error) {
        for (const company of (companiesRes.data ?? []) as Array<{ id: string; name: string | null }>) if (company.name) nameMap[company.id] = company.name;
      }
    }

    setMarketplaceByJob(marketplaceMap);
    setAssignedJobsById(Object.fromEntries(assignedJobs.map((job) => [job.id, job])));
    setOwnJobsById(Object.fromEntries(ownJobs.map((job) => [job.id, job])));
    setCompanyNames(nameMap);
    setBids(allRows);
    // Render the authenticated quote register without waiting for optional
    // booking-offer enrichment; sensitive actions remain gated below.
    setLoading(false);
    const token=readRouteAuthAccessToken();
    if(token){
      try{
        const offers=await fetchAllBookingOfferPages<{bid_id:string;status:string}>('/api/booking-offers',token);
        setPendingOfferBidIds(new Set(offers.filter(offer=>offer.status==='pending').map(offer=>offer.bid_id)));
        setOffersVerified(true);
      }catch{
        setError(previous=>previous||'Booking offer statuses could not be verified; use Bookings to check current offers.');
      }
    }
    refreshInFlightRef.current = false;
    setLoading(false);
  }, [canViewCompanyReceivedQuotes, companyId, driverId, userId]);

  useEffect(() => { void fetchBids(); }, [fetchBids]);
  useVisibleRefresh(
    () => fetchBids({ background: true }),
    { intervalMs: 30_000, minGapMs: 2_500 },
  );

  const viewForBid = useCallback((bid: BidRow): QuoteView => {
    if (bid.direction === 'incoming') {
      const job = ownJobsById[bid.job_id];
      if (job) return {
        access: 'own', pickup: ownerWeb?ownerJobAddress(job.pickup_location,job.pickup_postcode):job.pickup_location ?? job.pickup_postcode ?? 'Collection', delivery: ownerWeb?ownerJobAddress(job.delivery_location,job.delivery_postcode):job.delivery_location ?? job.delivery_postcode ?? 'Delivery',
        pickupDatetime: job.pickup_datetime, deliveryDatetime: job.delivery_datetime, vehicle: job.vehicle_type, service: serviceLabel(job.service_mode, job.direct_delivery_required), jobStatus: job.current_status || job.status, postedAt: job.exchange_posted_at, budget: job.budget_amount, currency: bid.currency || 'GBP',
        postingCompanyId: job.company_id, postingCompanyName: job.companies?.name ?? 'Your company', postingMemberId: null, postingPhone: null, postedBy: null,
        customerReference: job.customer_reference, bookingReference: job.booking_reference,
        distanceToPickupMiles: null, pickupEtaMinutes: null, jobDistanceMiles: job.job_distance_miles, jobDistanceMinutes: job.job_distance_minutes,
      };
    }

    const assigned = assignedJobsById[bid.job_id];
    if (assigned) return {
      access: 'assigned', pickup: ownerWeb?ownerJobAddress(assigned.pickup_location,assigned.pickup_postcode):assigned.pickup_location ?? assigned.pickup_postcode ?? 'Collection', delivery: ownerWeb?ownerJobAddress(assigned.delivery_location,assigned.delivery_postcode):assigned.delivery_location ?? assigned.delivery_postcode ?? 'Delivery',
      pickupDatetime: assigned.pickup_datetime, deliveryDatetime: assigned.delivery_datetime, vehicle: assigned.vehicle_type, service: serviceLabel(assigned.service_mode, assigned.direct_delivery_required), jobStatus: assigned.current_status || assigned.status, postedAt: assigned.exchange_posted_at, budget: assigned.budget_amount, currency: bid.currency || 'GBP',
      postingCompanyId: assigned.company_id, postingCompanyName: assigned.companies?.name ?? 'Posting member', postingMemberId: null, postingPhone: null, postedBy: null,
      customerReference: assigned.customer_reference, bookingReference: assigned.booking_reference,
      distanceToPickupMiles: null, pickupEtaMinutes: null, jobDistanceMiles: assigned.job_distance_miles, jobDistanceMinutes: assigned.job_distance_minutes,
    };

    const market = marketplaceByJob[bid.job_id];
    if (market) return {
      access: 'marketplace', pickup: market.pickup_area || 'Collection area TBC', delivery: market.delivery_area || 'Delivery area TBC',
      pickupDatetime: market.pickup_datetime, deliveryDatetime: market.delivery_datetime,
      vehicle: market.requested_vehicle_label ?? market.requested_vehicle_type ?? market.vehicle_type,
      service: serviceLabel(market.service_mode, market.direct_delivery_required),
      jobStatus: market.status,
      postedAt: market.exchange_posted_at,
      budget: market.budget_amount, currency: market.currency || bid.currency || 'GBP',
      postingCompanyId: market.member.companyId || market.company_id, postingCompanyName: market.member.name, postingMemberId: market.member.memberId,
      postingPhone: market.member.phone, postedBy: market.member.postedBy, customerReference: null, bookingReference: null,
      distanceToPickupMiles: market.distance_to_pickup_miles, pickupEtaMinutes: market.pickup_eta_minutes, jobDistanceMiles: market.distance_miles, jobDistanceMinutes: market.distance_minutes,
      freightDetails: { weightKg: market.weight_kg ?? null, pallets: market.pallets ?? null, packaging: market.packaging ?? null, lengthCm: market.length_cm ?? null, widthCm: market.width_cm ?? null, heightCm: market.height_cm ?? null, paymentTerms: market.payment_terms ?? null, publicNotes: market.public_quote_notes ?? null },
    };

    return {
      access: 'protected', pickup: 'Route protected', delivery: 'Pending authorised allocation', pickupDatetime: null, deliveryDatetime: null,
      vehicle: null, service: 'Marketplace Load', jobStatus: null, postedAt: null, budget: null, currency: bid.currency || 'GBP', postingCompanyId: null, postingCompanyName: 'Posting member', postingMemberId: null,
      postingPhone: null, postedBy: null, customerReference: null, bookingReference: null,
      distanceToPickupMiles: null, pickupEtaMinutes: null, jobDistanceMiles: null, jobDistanceMinutes: null,
    };
  }, [assignedJobsById, marketplaceByJob, ownJobsById,ownerWeb]);

  const handleWithdrawBid = async (bidId: string) => {
    if (!isSupabaseConfigured || !userId) return;
    if (pendingWithdrawalsRef.current.has(bidId)) return;
    setError('');
    const token = readRouteAuthAccessToken();
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      return;
    }
    pendingWithdrawalsRef.current.add(bidId);
    setPendingWithdrawals(new Set(pendingWithdrawalsRef.current));
    const previousBid = bids.find((bid) => bid.id === bidId);
    // Confirm the tap immediately; reconcile with the server without blocking the card.
    if(!ownerWeb)setBids((current) => current.map((bid) => bid.id === bidId ? { ...bid, status: 'withdrawn' } : bid));
    try {
      const response = await fetch(`/api/driver/bids/${encodeURIComponent(bidId)}/withdraw`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string;success?:boolean;status?:string };
      if (!response.ok || (ownerWeb&&(payload.success!==true||payload.status!=='withdrawn'))) throw new Error(payload.error ?? 'The quote could not be withdrawn. Please try again.');
      if(ownerWeb)setBids(current=>current.map(bid=>bid.id===bidId?{...bid,status:'withdrawn'}:bid));
      void fetchBids({ background: true });
    } catch (cause) {
      if (previousBid) setBids((current) => current.map((bid) => bid.id === bidId ? previousBid : bid));
      setError(cause instanceof Error ? cause.message : 'The quote could not be withdrawn. Please try again.');
    } finally {
      pendingWithdrawalsRef.current.delete(bidId);
      setPendingWithdrawals(new Set(pendingWithdrawalsRef.current));
    }
  };

  const updateQuoteLifecycle = async (
    bidId: string,
    action: 'viewed' | 'shortlist' | 'unshortlist' | 'archive_poster' | 'unarchive_poster' | 'archive_bidder' | 'unarchive_bidder',
  ) => {
    if (!isSupabaseConfigured || !userId) return;
    setError('');
    const token = readRouteAuthAccessToken();
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      return;
    }
    const response = await fetch(`/api/workspace/bids/${encodeURIComponent(bidId)}/lifecycle`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? 'The quote lifecycle could not be updated.');
      return;
    }
    void fetchBids({ background: true });
  };

  const filteredBids = useMemo(() => bids.filter((bid) => {
    const view = viewForBid(bid);
    if (!withinWindow(view.pickupDatetime, appliedFilters.pickupWithin)) return false;
    if (!withinWindow(view.deliveryDatetime, appliedFilters.deliveryWithin)) return false;
    const refNeedle = appliedFilters.loadRef.trim().toLowerCase();
    const bookedByNeedle = appliedFilters.bookedBy.trim().toLowerCase();
    if (refNeedle && ![bid.job_id, view.customerReference, view.bookingReference].filter(Boolean).join(' ').toLowerCase().includes(refNeedle)) return false;
    const counterpart = bid.direction === 'incoming' && bid.company_id ? companyNames[bid.company_id] : view.postingCompanyName;
    if (bookedByNeedle && ![view.postingCompanyName, counterpart, view.postingMemberId].filter(Boolean).join(' ').toLowerCase().includes(bookedByNeedle)) return false;
    return true;
  }), [appliedFilters, bids, companyNames, viewForBid]);

  const tabBids = useMemo(() => filteredBids.filter((bid) => {
    if (ownerWeb) return ownerQuoteMatches(bid,ownerScope);
    if (quoteScope === 'total') return true;
    if (quoteScope === 'received') return bid.direction === 'incoming';
    if (quoteBucket(bid) !== activeTab) return false;
    if (activeTab === 'awarded' || submittedView === 'all') return true;
    const stage=canonicalQuoteStage(bid,bid.direction==='incoming'?'poster':'bidder');
    const historic=isTerminalQuoteStage(stage);
    return submittedView === 'history' ? historic : !historic;
  }), [activeTab, filteredBids, submittedView, quoteScope,ownerWeb,ownerScope]);
  const clearFilters = () => {setFilters(EMPTY_FILTERS);setAppliedFilters(EMPTY_FILTERS);setSelected(null);};
  const bookedByOptions=useMemo(()=>[...new Set(bids.map(bid=>{
    const view=viewForBid(bid);
    return bid.direction==='incoming'&&bid.company_id?companyNames[bid.company_id]??'Quoting member':view.postingCompanyName;
  }).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[bids,companyNames,viewForBid]);
  const available=!!userId&&isSupabaseConfigured&&!error&&!loading;
  const stageOf=(bid:BidRow)=>ownerWeb?ownerQuoteStage(bid):canonicalQuoteStage(bid,bid.direction==='incoming'?'poster':'bidder');
  const quoteRows:QuoteRegisterRow[]=tabBids.map(bid=>{
    const view=viewForBid(bid);
    const bidPrice=bid.bid_price_gbp??bid.amount??null;
    const counterpartName=bid.direction==='incoming'?(bid.company_id?companyNames[bid.company_id]??'Quoting member':'Owner driver'):view.postingCompanyName;
    const counterpartCompanyId=bid.direction==='incoming'?bid.company_id:view.postingCompanyId;
    const quoteStage=stageOf(bid);
    const pickupLabel=cxSlotParts(view.pickupDatetime);
    const deliveryLabel=cxSlotParts(view.deliveryDatetime);
    const vehicle=view.vehicle?.replace(/_/g,' ')??'Vehicle not supplied';
    const jobStatus=String(view.jobStatus??'').toLowerCase();
    const sold=quoteStage==='unsuccessful'||quoteStage==='accepted'||['awarded','allocated','booked','in_progress','completed','delivered'].includes(jobStatus);
    const quoteAmount=money(bidPrice,bid.currency||'GBP');
    const pendingBookingOffer=bid.direction==='outgoing'&&pendingOfferBidIds.has(bid.id);
    const fullDetailsRestricted=view.access==='protected'||(view.access!=='assigned'&&view.access!=='own'&&(sold||['withdrawn','expired','archived'].includes(quoteStage)));
    const activeQuote=offersVerified&&bid.direction==='outgoing'&&!pendingBookingOffer&&!sold&&['submitted','viewed','shortlisted'].includes(quoteStage);
    return {id:bid.id,reference:view.bookingReference||view.customerReference||'XDL-'+bid.job_id.slice(0,8).toUpperCase(),
      origin:view.pickup,destination:view.delivery,member:counterpartName,
      submitted:cxShortWhen(bid.updated_at??bid.created_at),submittedSort:bid.updated_at??bid.created_at,amount:quoteAmount,amountSort:bidPrice??-1,
      stage:quoteStage,status:pendingBookingOffer?'Booking offer pending your acceptance':quoteStageLabel(quoteStage),
      budgetDelta:view.budget!=null&&view.budget>0&&bidPrice!=null?Math.round((bidPrice-view.budget)/view.budget*100)+'%':undefined,
      detail:()=> <><QuoteDetailGrid>
        <QuoteInfo label="Quote status">{pendingBookingOffer?'Booking offer pending your acceptance':quoteStageLabel(quoteStage)}</QuoteInfo>
        <QuoteInfo label="Quote">{quoteAmount}</QuoteInfo>
        <QuoteInfo label="Collection">{pickupLabel.primary} {pickupLabel.meta}</QuoteInfo>
        <QuoteInfo label="Delivery">{view.deliveryDatetime?deliveryLabel.primary+' '+deliveryLabel.meta:'ASAP'}</QuoteInfo>
        <QuoteInfo label="To Collection">{view.distanceToPickupMiles!=null?view.distanceToPickupMiles.toFixed(1)+' miles':'Not Supplied'}</QuoteInfo>
        <QuoteInfo label="Job Distance">{view.jobDistanceMiles!=null?view.jobDistanceMiles.toFixed(1)+' miles':'Not Supplied'}</QuoteInfo>
        <QuoteInfo label="Requested">{vehicle}</QuoteInfo><QuoteInfo label="Proposed price">{money(view.budget,view.currency)}</QuoteInfo>
        <QuoteInfo label="Service">{view.service||'Marketplace Load'}</QuoteInfo><QuoteInfo label="Posted">{cxWhen(view.postedAt||bid.created_at)}</QuoteInfo>
        <QuoteInfo label="Quote from Member">{counterpartCompanyId?<MemberIdentityLink companyId={counterpartCompanyId}>{counterpartName}</MemberIdentityLink>:counterpartName}{view.postingMemberId&&<p>{view.postingMemberId}</p>}</QuoteInfo>
        <QuoteInfo label="Phone">{view.postingPhone?<a href={'tel:'+view.postingPhone.replace(/\s+/g,'')}>{view.postingPhone}</a>:'Not Supplied'}</QuoteInfo>
        <QuoteInfo label="ETA">{view.pickupEtaMinutes!=null?Math.round(view.pickupEtaMinutes)+' min':'Not Supplied'}</QuoteInfo>
        {view.freightDetails&&<><QuoteInfo label="Weight">{view.freightDetails.weightKg!=null?view.freightDetails.weightKg+' kg':'Not Supplied'}</QuoteInfo><QuoteInfo label="Packaging">{[view.freightDetails.pallets!=null?view.freightDetails.pallets+' pallets':null,view.freightDetails.packaging].filter(Boolean).join(' · ')||'Not Supplied'}</QuoteInfo><QuoteInfo label="Dimensions">{[view.freightDetails.lengthCm,view.freightDetails.widthCm,view.freightDetails.heightCm].every(v=>v!=null)?[view.freightDetails.lengthCm,view.freightDetails.widthCm,view.freightDetails.heightCm].join(' × ')+' cm':'Not Supplied'}</QuoteInfo><QuoteInfo label="Payment terms">{view.freightDetails.paymentTerms||'Not Supplied'}</QuoteInfo></>}
      </QuoteDetailGrid>
      {view.freightDetails?.publicNotes&&<QuoteInfo label="Load Notes"><p className="whitespace-pre-wrap">{view.freightDetails.publicNotes}</p></QuoteInfo>}
      {bid.message&&<QuoteInfo label="Quote Notes"><p className="whitespace-pre-wrap">{bid.message}</p></QuoteInfo>}
      <div className="flex flex-wrap gap-2">
        {pendingBookingOffer&&<Button onClick={()=>router.push('/driver/won-work')}>Review Booking Offer</Button>}
        {activeQuote&&<Button variant="danger" disabled={pendingWithdrawals.has(bid.id)} onClick={()=>void handleWithdrawBid(bid.id)}>{pendingWithdrawals.has(bid.id)?'Cancelling...':'Cancel Quote'}</Button>}
        {!pendingBookingOffer&&!fullDetailsRestricted&&<Button variant="secondary" onClick={()=>router.push(view.access==='assigned'||view.access==='own'?'/driver/jobs/'+bid.job_id:'/driver/loads/'+bid.job_id)}>View Details</Button>}
        {fullDetailsRestricted&&!pendingBookingOffer&&<p className="text-sm text-muted-foreground">Only your saved quotation is available; private job details remain protected.</p>}
        {bid.direction==='incoming'&&quoteStage==='shortlisted'&&<Button variant="secondary" onClick={()=>void updateQuoteLifecycle(bid.id,'unshortlist')}>Remove shortlist</Button>}
        {bid.direction==='incoming'&&['submitted','viewed'].includes(quoteStage)&&<Button variant="secondary" onClick={()=>void updateQuoteLifecycle(bid.id,'shortlist')}>Shortlist</Button>}
        {quoteStage!=='archived'&&['accepted','unsuccessful','withdrawn','expired'].includes(quoteStage)&&<Button variant="secondary" onClick={()=>void updateQuoteLifecycle(bid.id,bid.direction==='incoming'?'archive_poster':'archive_bidder')}>Archive</Button>}
        {quoteStage==='archived'&&<Button variant="secondary" onClick={()=>void updateQuoteLifecycle(bid.id,bid.direction==='incoming'?'unarchive_poster':'unarchive_bidder')}>Restore</Button>}
      </div></>
    };
  });
  const tabs=ownerWeb?OWNER_QUOTE_SCOPES.map(({id,label})=>({value:id as string,label,count:available?bids.filter(b=>ownerQuoteMatches(b,id)).length:null})):
    [{value:'received',label:'Received',count:available?bids.filter(b=>b.direction==='incoming').length:null},{value:'history',label:'Archived / Unsuccessful'},{value:'submitted',label:'Submitted',count:available?bids.filter(b=>quoteBucket(b)==='submitted').length:null},{value:'awarded',label:'Awarded',count:available?bids.filter(b=>quoteBucket(b)==='awarded').length:null},{value:'total',label:'All Quotes',count:available?bids.length:null}];
  const tabValue=ownerWeb?ownerScope:quoteScope==='submitted'&&submittedView==='history'?'history':quoteScope;
  const choose=(v:string)=>{if(ownerWeb){setOwnerScope(v as OwnerQuoteScope);return;}if(v==='history'){setActiveTab('submitted');setQuoteScope('submitted');setSubmittedView('history');}else if(v==='submitted'){setActiveTab('submitted');setQuoteScope('submitted');setSubmittedView('active');}else if(v==='awarded'){setActiveTab('awarded');setQuoteScope('awarded');}else if(v==='received'||v==='total')setQuoteScope(v);};
  return <ProtectedRoute allowedRoles={['driver']}><HerculesQuoteRegister role="driver" rows={quoteRows} stages={bids.filter(b=>b.direction==='outgoing').map(stageOf)} available={available} loading={loading}
    search={appliedFilters.loadRef} onSearch={v=>{setFilters(current=>({...current,loadRef:v}));setAppliedFilters(current=>({...current,loadRef:v}));}} filters={tabs} value={tabValue} onChange={choose}
    selected={selected} onClose={()=>setSelected(null)} onSelect={id=>{setSelected(id);const bid=bids.find(b=>b.id===id);if(bid?.direction==='incoming'&&!bid.viewed_at)void updateQuoteLifecycle(id,'viewed');}}
    pageSize={pageSize} actions={<Button variant="secondary" onClick={()=>void fetchBids()} disabled={loading}>Refresh</Button>}
    alerts={error&&<p role="alert" className="rounded-lg border p-3 text-sm text-destructive">{error}</p>}
    advanced={<details className="border-t px-4 py-3"><summary className="cursor-pointer text-sm font-medium">Additional filters</summary><div className="grid items-end gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col gap-1 text-sm">Pickup Time Within<select className="rounded-md border bg-background p-2" value={filters.pickupWithin} onChange={e=>setFilters(current=>({...current,pickupWithin:e.target.value as TimeWindow}))}>{TIME_WINDOWS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Delivery Time Within<select className="rounded-md border bg-background p-2" value={filters.deliveryWithin} onChange={e=>setFilters(current=>({...current,deliveryWithin:e.target.value as TimeWindow}))}>{TIME_WINDOWS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Booked by<select className="rounded-md border bg-background p-2" value={filters.bookedBy} onChange={e=>setFilters(current=>({...current,bookedBy:e.target.value}))}><option value="">Any</option>{bookedByOptions.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Per page<select className="rounded-md border bg-background p-2" aria-label="Quote results per page" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label>
      <div className="flex gap-2"><Button onClick={()=>setAppliedFilters(filters)}>Search</Button><Button variant="secondary" onClick={clearFilters}>Clear</Button></div>
      {!ownerWeb&&quoteScope==='submitted'&&<div role="group" aria-label="Submitted quote activity" className="flex flex-wrap gap-2 sm:col-span-2">{(['active','history','all'] as const).map(v=><Button key={v} variant={submittedView===v?'default':'secondary'} aria-pressed={submittedView===v} onClick={()=>setSubmittedView(v)}>{v==='active'?'Active quotes':v==='history'?'Withdrawn / expired / unsuccessful':'All submitted records'}</Button>)}</div>}
    </div></details>}
  /></ProtectedRoute>;
}

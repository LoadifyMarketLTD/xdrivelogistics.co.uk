'use client';
import { WORKSPACE_READINESS_CHANGED } from '../../../lib/workspaceReadiness';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import { DEFAULT_REGISTER_FILTERS, registerPage, type RegisterQuickFilters, type RegisterSummary } from '../../../lib/marketplaceRegister';
import { resolveActiveCompanyId } from '../../../lib/activeCompany';
import { supabase } from '../../../lib/supabaseClient';
import { marketplaceVehicleSizeOptions, marketplaceVehicleSizeRank } from '../../../lib/vehicleSizeRange';
import { canonicalQuoteStage } from '../../../lib/quotes/canonicalQuote';
import { canCompanyAdminQuote, canCompanyAdminCancelQuote, companyAdminQuoteStage, companyAdminBidAmount } from './companyAdminQuotePolicy';
import { type MarketplaceQuoteMeta } from './MarketplaceQuoteNowDialog';
import { operationalLocationLabel } from './locationPresentation';
export type LoadRow = {
  id: string; company_id: string | null; pickup_location: string | null; pickup_postcode: string | null; pickup_datetime: string | null; pickup_time_slot: string | null;
  delivery_location: string | null; delivery_postcode: string | null; delivery_datetime: string | null; delivery_time_slot: string | null;
  vehicle_type: string | null; requested_vehicle_type: string | null; requested_vehicle_label: string | null; cargo_type: string | null; requested_cargo_label: string | null;
  pallets: number | null; weight_kg: number | string | null; budget_amount: number | string | null; currency: string | null; is_fixed_price: boolean | null;
  payment_terms: string | null; hard_copy_pod: string | null;
  customer_reference: string | null; booking_reference: string | null; special_requirements: string | null; access_restrictions: string | null;
  exchange_posted_at: string | null; exchange_visibility: string | null; direct_invite_company_id: string | null; posterName: string; posterMemberCode: string | null; posterPhone: string | null;
  pickupCoordinates: { lat: number; lng: number } | null; deliveryCoordinates: { lat: number; lng: number } | null;
  distanceFromSearchOriginMiles: number | null; distanceToSearchDestinationMiles: number | null; journeyDistanceMiles: number | null; jobDescription: string; loadType: string; myBid: BidRow | null;
};

export type BidJob = { id?: string; pickup_location?: string | null; pickup_postcode?: string | null; delivery_location?: string | null; delivery_postcode?: string | null; pickup_datetime?: string | null; pickup_time_slot?: string | null; delivery_datetime?: string | null; delivery_time_slot?: string | null; vehicle_type?: string | null; requested_vehicle_label?: string | null; requested_cargo_label?: string | null; cargo_type?: string | null; pallets?: number | null; weight_kg?: number | string | null; length_cm?: number | string | null; width_cm?: number | string | null; height_cm?: number | string | null; status?: string | null; current_status?: string | null; budget_amount?: number | string | null; currency?: string | null; service_mode?: string | null; direct_delivery_required?: boolean | null; load_details?: string | null; special_requirements?: string | null; exchange_posted_at?: string | null; posterName?: string; posterMemberCode?: string | null; posterPhone?: string | null; };

export type BidRow = { id: string; job_id: string; company_id: string | null; amount: number | string | null; bid_price_gbp: number | string | null; currency: string | null; message: string | null; status: string; viewed_at?: string | null; shortlisted_at?: string | null; poster_archived_at?: string | null; bidder_archived_at?: string | null; created_at: string; job?: BidJob | null; };

export type WonRow = { id: string; pickup_location?: string | null; pickup_postcode?: string | null; delivery_location?: string | null; delivery_postcode?: string | null; pickup_datetime?: string | null; delivery_datetime?: string | null; vehicle_type?: string | null; requested_vehicle_label?: string | null; status?: string | null; current_status?: string | null; budget_amount?: number | string | null; currency?: string | null; posterName?: string; posterMemberCode?: string | null; };

export type SearchResponse = { summary?: RegisterSummary; rows?: LoadRow[]; total?: number; page?: number; pageSize?: number; totalPages?: number; radiusSearch?: { fromResolved?: boolean; toResolved?: boolean; fromRadius?: number; toRadius?: number; }; generatedAt?: string; error?: string; referenceId?: string; };

export type ListResponse<T> = { rows?: T[]; total?: number; generatedAt?: string; error?: string; referenceId?: string; };

export type Filters = { from: string; fromRadius: string; to: string; toRadius: string; vehicle: string; minVehicle: string; maxVehicle: string; body: string; freight: string; member: string; description: string; loadType: string; postedWithinHours: string; dateFrom: string; dateTo: string; minBudget: string; maxBudget: string; pageSize: string; };

export type RecentSearch = { id: string; label: string; filters: Filters; createdAt: string; };

export type QuoteStateView = 'received' | 'archived' | 'submitted' | 'unsuccessful' | 'all' | 'awarded' | 'expired' | 'lost';

export type QuoteTimeWindow = 'any' | '2' | '4' | '8' | '24';

export type QuoteFilters = { pickupWithin: QuoteTimeWindow; deliveryWithin: QuoteTimeWindow; loadRef: string; bookedBy: string };

export type FleetVehicle = { id: string; reg_plate: string | null; type: string | null; make: string | null; model: string | null };

export type QuoteExtraKind = 'congestion' | 'ferry' | 'tolls' | 'ulez';

export type QuoteExtra = { id: string; kind: QuoteExtraKind; amount: string };

export const EMPTY_QUOTE_FILTERS: QuoteFilters = { pickupWithin: 'any', deliveryWithin: 'any', loadRef: '', bookedBy: '' };

export const QUOTE_EXTRA_OPTIONS: Array<{ value: QuoteExtraKind; label: string }> = [
  { value: 'congestion', label: 'Congestion Charge' },
  { value: 'ferry', label: 'Ferry Charge' },
  { value: 'tolls', label: 'Tolls' },
  { value: 'ulez', label: 'ULEZ' },
];

export const QUOTE_TIME_WINDOWS: Array<{ value: QuoteTimeWindow; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: '2', label: '2 hours' },
  { value: '4', label: '4 hours' },
  { value: '8', label: '8 hours' },
  { value: '24', label: '24 hours' },
];

export const DEFAULT_FILTERS: Filters = { from: '', fromRadius: '10', to: '', toRadius: '30', vehicle: '', minVehicle: 'motorbike', maxVehicle: 'luton', body: '', freight: '', member: '', description: 'any', loadType: 'all', postedWithinHours: '', dateFrom: '', dateTo: '', minBudget: '', maxBudget: '', pageSize: '10' };

export const VEHICLE_OPTIONS = [['', 'Any vehicle'], ['swb_van', 'SWB Van'], ['mwb_van', 'MWB Van'], ['lwb_van', 'LWB Van'], ['xlwb_van', 'XLWB Van'], ['luton', 'Luton'], ['luton_tail_lift', 'Luton Tail Lift'], ['curtainside_van', 'Curtainside Van'], ['truck_7_5t', '7.5T'], ['truck_18t', '18T'], ['truck_26t', '26T'], ['artic', 'Artic']] as const;

export const VEHICLE_SIZE_OPTIONS = marketplaceVehicleSizeOptions();

export const DESCRIPTION_OPTIONS = [['any', 'Any timing'], ['same_day_timed', 'Same Day - Timed'], ['same_day_non_timed', 'Same Day - Non Timed'], ['next_day_timed', 'Next Day - Timed'], ['next_day_non_timed', 'Next Day - Non Timed'], ['3_5_days', '3 - 5 Days'], ['multi_drop', 'Multi-Drop'], ['other_notes', 'Other - Specified in Notes'], ['deliver_direct', 'Deliver Direct']] as const;

export const LOAD_TYPES = [['all', 'All Live'], ['on_demand', 'On Demand'], ['regular_load', 'Regular Load'], ['daily_hire', 'Daily Hire']] as const;

export const radiusOptions = ['10', '20', '30', '50', '100', '200', '300'];

export const fieldStyle = { height: 28, border: '1px solid #cbd5e1', borderRadius: 3, padding: '0 7px', background: '#fff', color: '#0f172a', fontSize: '11px', minWidth: 0 } as const;

export const labelStyle = { display: 'block', color: '#475569', fontSize: '11px', fontWeight: 500, lineHeight: '14px', marginBottom: 3 } as const;

export const money = (value: unknown, currency = 'GBP') => { if(value == null || String(value).trim()==='') return 'Not supplied'; const amount = Number(value); if (!Number.isFinite(amount)) return '—'; try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency || 'GBP' }).format(amount); } catch { return `£${amount.toFixed(2)}`; } };

export const when = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not set';

export const cxWhen = (value: string | null | undefined) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '';
  const zone = parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
  return `${hour}:${minute}${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}`;
};

export const cxShortWhen = (value: string | null | undefined) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return `${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} ${date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`;
};

export const cxSlotParts = (value: string | null | undefined, slot: string | null | undefined) => {
  const cleanSlot = String(slot ?? '').trim();
  if (cleanSlot.toUpperCase() === 'ASAP') return { primary: 'ASAP', meta: '' };
  if (!value) return { primary: cleanSlot || 'Not set', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: cleanSlot || 'Not set', meta: '' };
  const zone = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  const primary = cleanSlot ? cleanSlot.replace(/\s*[–-]\s*/g, ' – ') : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return { primary, meta: `${zone ? ` (${zone})` : ''} ${date.toLocaleDateString('en-GB')}` };
};

export const cxQuoteServiceLabel = (job: BidJob | null | undefined) => {
  if (!job) return 'Load';
  if (job.direct_delivery_required || String(job.service_mode ?? '').toLowerCase().includes('direct')) return 'Deliver Direct';
  const pickup = job.pickup_datetime ? new Date(job.pickup_datetime) : null;
  const delivery = job.delivery_datetime ? new Date(job.delivery_datetime) : null;
  if (pickup && delivery && !Number.isNaN(pickup.getTime()) && !Number.isNaN(delivery.getTime())) {
    const pickupDay = pickup.toLocaleDateString('en-GB');
    const deliveryDay = delivery.toLocaleDateString('en-GB');
    if (pickupDay === deliveryDay) return 'Same Day - Timed';
  }
  return 'Deliver Direct';
};

export const withinQuoteWindow = (value: string | null | undefined, window: QuoteTimeWindow) => {
  if (window === 'any') return true;
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return false;
  return timestamp >= Date.now() && timestamp <= Date.now() + Number(window) * 60 * 60 * 1000;
};

export const vehicleLabel = (row: Pick<LoadRow, 'requested_vehicle_label' | 'requested_vehicle_type' | 'vehicle_type'>) => row.requested_vehicle_label || row.requested_vehicle_type?.replace(/_/g, ' ') || row.vehicle_type?.replace(/_/g, ' ') || 'Vehicle not specified';

export const vehicleFamilyKey = (label: string) => {
  const value = label.toLowerCase().replace(/_/g, ' ');
  if (/\bluton\b|box van|box truck/.test(value)) return 'luton';
  if (/\bxlwb\b|extra[- ]?long|4m\+/.test(value)) return 'xlwb';
  if (/\blwb\b|long wheelbase|up to 4m/.test(value)) return 'lwb';
  if (/\bmwb\b|medium wheelbase/.test(value)) return 'mwb';
  if (/\bswb\b|short wheelbase/.test(value)) return 'swb';
  if (/small van|s\/van|compact|car derived/.test(value)) return 'small';
  return value.trim();
};

export const vehicleImageSrc = (label: string) => {
  const family = vehicleFamilyKey(label);
  if (family === 'luton') return '/assets/vehicles/luton.png';
  if (family === 'xlwb') return '/assets/vehicles/xlwb.png';
  if (family === 'lwb' || family === 'mwb') return '/assets/vehicles/lwb.png';
  if (family === 'swb') return '/assets/vehicles/swb.png';
  if (family === 'small') return '/assets/vehicles/small-van.png';
  return '/assets/vehicles/swb.png';
};

export const routeLabel = (location: string | null | undefined, postcode: string | null | undefined) => operationalLocationLabel(location, postcode);

export const bidAmount = (bid: Pick<BidRow, 'bid_price_gbp' | 'amount'>) => { const preferred = Number(bid.bid_price_gbp); if (Number.isFinite(preferred)) return preferred; const legacy = Number(bid.amount); return Number.isFinite(legacy) ? legacy : null; };

export const bidStage = (bid: BidRow) => canonicalQuoteStage(bid, 'bidder', { jobExpired: ['expired', 'cancelled'].includes(String(bid.job?.current_status ?? bid.job?.status ?? '').toLowerCase()) });

export const loadTypeLabel = (value: string) => LOAD_TYPES.find(([id]) => id === value)?.[1] ?? value.replace(/_/g, ' ');

export const descriptionLabel = (value: string) => DESCRIPTION_OPTIONS.find(([id]) => id === value)?.[1] ?? value.replace(/_/g, ' ');

export function friendlyError(payload: { error?: string; referenceId?: string }, fallback: string) { const message = payload.error || fallback; return payload.referenceId ? `${message} Reference: ${payload.referenceId}` : message; }
export type CompanyMarketplaceProps = {
  initialTab?: 'loads' | 'bids' | 'won';
  fixtureData?: { companyId: string; loads?: LoadRow[]; bids?: BidRow[]; won?: WonRow[]; vehicles?: FleetVehicle[]; autoOpenQuoteId?: string };
};
export function useCompanyMarketplaceController({
  initialTab = 'loads',
  fixtureData,
}:CompanyMarketplaceProps = {}) {
const { user, hasSupabaseSession } = useAuth();
const companyAdmin = Boolean(fixtureData) || (user?.workspaceRole ?? resolveWorkspaceRole(user)) === 'company_admin';
const [companyId, setCompanyId] = useState<string | null>(() => fixtureData?.companyId ?? null);
const [tab] = useState<'loads' | 'bids' | 'won'>(initialTab);
const [filters, setFilters] = useState<Filters>(()=>companyAdmin?{...DEFAULT_FILTERS,minVehicle:"",maxVehicle:""}:DEFAULT_FILTERS);
const [page, setPage] = useState(1);
const [quick, setQuick] = useState<RegisterQuickFilters>(DEFAULT_REGISTER_FILTERS);
const [registerSummary, setRegisterSummary] = useState<RegisterSummary|null>(null);
const loadSequence=useRef(0);
const loadAbort=useRef<AbortController|null>(null);
useEffect(() => () => { ++loadSequence.current; loadAbort.current?.abort(); }, []);
const [loads, setLoads] = useState<LoadRow[]>(() => fixtureData?.loads ?? []);
const [bids, setBids] = useState<BidRow[]>(() => fixtureData?.bids ?? []);
const [won, setWon] = useState<WonRow[]>(() => fixtureData?.won ?? []);
const [wonSearch, setWonSearch] = useState('');
const [wonLoadedFor,setWonLoadedFor]=useState<string|null>(null);
const [total, setTotal] = useState(() => initialTab === 'bids' ? fixtureData?.bids?.length ?? 0 : fixtureData?.loads?.length ?? 0);
const [totalPages, setTotalPages] = useState(1);
const [loading, setLoading] = useState(false);
const [error, setError] = useState('');
const [notice, setNotice] = useState('');
const [generatedAt, setGeneratedAt] = useState<string | null>(null);
const [viewMode, setViewMode] = useState<'list' | 'map' | 'beta-map'>('list');
const [advancedSearchOpen, setAdvancedSearchOpen] = useState(false);
const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
const [memberTarget, setMemberTarget] = useState<LoadRow | null>(null);
const [bidTarget, setBidTarget] = useState<LoadRow | null>(null);
const [quoteAmount, setQuoteAmount] = useState('');
const [quoteMessage, setQuoteMessage] = useState('');
const [quoteCurrency, setQuoteCurrency] = useState<'GBP' | 'EUR' | 'USD'>('GBP');
const [quoteVehicles, setQuoteVehicles] = useState<FleetVehicle[]>(() => fixtureData?.vehicles ?? []);
const [quoteVehiclesLoading, setQuoteVehiclesLoading] = useState(false);
const [quoteVehicleId, setQuoteVehicleId] = useState('');
const [quoteExtras, setQuoteExtras] = useState<QuoteExtra[]>([]);
const [quoteStateView, setQuoteStateView] = useState<QuoteStateView>('submitted');
const [quoteFilters, setQuoteFilters] = useState<QuoteFilters>(EMPTY_QUOTE_FILTERS);
const [quoteSearch, setQuoteSearch] = useState('');
const [appliedQuoteFilters, setAppliedQuoteFilters] = useState<QuoteFilters>(EMPTY_QUOTE_FILTERS);
const [expandedQuotes, setExpandedQuotes] = useState<Set<string>>(() => new Set());
const [working, setWorking] = useState(false);
useEffect(() => { if (fixtureData) return; if (!hasSupabaseSession || !user?.id) return; void resolveActiveCompanyId({ userId: user.id, fallbackCompanyId: user.companyId ?? null }).then(setCompanyId); }, [fixtureData, hasSupabaseSession, user?.id, user?.companyId]);
const recentKey = companyId ? `xdrive:company-marketplace:recent:${companyId}` : null;
const defaultKey = companyId ? `xdrive:company-marketplace:default:${companyId}` : null;
useEffect(() => { if (!recentKey) return; try { const parsed = JSON.parse(localStorage.getItem(recentKey) ?? '[]') as RecentSearch[]; setRecentSearches(Array.isArray(parsed) ? parsed.slice(0, 6) : []); } catch { setRecentSearches([]); } }, [recentKey]);
const getToken = useCallback(async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token ?? null; }, []);
const buildSearchParams = useCallback((requestedPage: number) => {
    const params = new URLSearchParams({ view: 'loads', companyId: companyId ?? '', page: String(requestedPage), pageSize: filters.pageSize, fromRadius: filters.fromRadius, toRadius: filters.toRadius, loadType: filters.loadType, description: filters.description });
    if(companyAdmin){params.set("register","hercules");params.set("quickFilter",quick.filter);params.set("quickSearch",quick.search);params.set("quickRegion",quick.region);params.set("quickVehicle",quick.vehicle);params.set("quickWhen",quick.when);}
    const optional: Array<[string, string]> = [['from', filters.from], ['to', filters.to], ['vehicle', filters.vehicle], ['minVehicle', filters.minVehicle], ['maxVehicle', filters.maxVehicle], ['body', filters.body], ['freight', filters.freight], ['member', filters.member], ['postedWithinHours', filters.postedWithinHours], ['dateFrom', filters.dateFrom], ['dateTo', filters.dateTo], ['minBudget', filters.minBudget], ['maxBudget', filters.maxBudget]];
    for (const [key, value] of optional) if (value.trim()) params.set(key, value.trim());
    return params;
  }, [companyId, filters, companyAdmin, quick]);
const rememberSearch = useCallback(() => {
    if (!recentKey) return;
    const parts = [filters.from && `FROM ${filters.from}`, filters.to && `TO ${filters.to}`, filters.minVehicle && `Min ${VEHICLE_SIZE_OPTIONS.find((option) => option.value === filters.minVehicle)?.label ?? filters.minVehicle}`, filters.maxVehicle && `Max ${VEHICLE_SIZE_OPTIONS.find((option) => option.value === filters.maxVehicle)?.label ?? filters.maxVehicle}`, filters.vehicle && vehicleLabel({ requested_vehicle_label: null, requested_vehicle_type: filters.vehicle, vehicle_type: null }), filters.member && `Member ${filters.member}`, filters.loadType !== 'all' && loadTypeLabel(filters.loadType)].filter(Boolean);
    const item: RecentSearch = { id: `${Date.now()}`, label: parts.length ? parts.join(' · ') : 'All live loads', filters: { ...filters }, createdAt: new Date().toISOString() };
    setRecentSearches((current) => { const next = [item, ...current.filter((entry) => entry.label !== item.label)].slice(0, 6); localStorage.setItem(recentKey, JSON.stringify(next)); return next; });
  }, [filters, recentKey]);
const loadLoads = useCallback(async (requestedPage = 1, remember = false) => {
    const sequence=++loadSequence.current;
    loadAbort.current?.abort();const abort=new AbortController();loadAbort.current=abort;
    if (fixtureData) {
      const source = fixtureData.loads ?? [];
      const filteredFixture = filters.loadType === 'all' ? source : source.filter((row) => row.loadType === filters.loadType);
      if(companyAdmin){const result=registerPage(filteredFixture,quick,fixtureData.companyId,Date.now(),requestedPage,Number(filters.pageSize));setLoads(result.rows);setTotal(result.total);setPage(result.page);setTotalPages(result.totalPages);setRegisterSummary(result.summary);}else{setLoads(filteredFixture);setTotal(filteredFixture.length);setPage(1);setTotalPages(1);}setGeneratedAt(new Date().toISOString());setLoading(false);setError("");
      return;
    }
    if (!companyId) return;
    const minRank = marketplaceVehicleSizeRank(filters.minVehicle); const maxRank = marketplaceVehicleSizeRank(filters.maxVehicle);
    if (minRank != null && maxRank != null && minRank > maxRank) { setError('Minimum vehicle must not be larger than maximum vehicle.');setLoading(false);setLoads([]);setRegisterSummary(null);return; }
    setLoading(true); setError(''); setNotice('');
    const token = await getToken(); if(sequence!==loadSequence.current)return; if (!token) { setLoading(false); setError('Your session has expired. Sign in again.');setLoads([]);setRegisterSummary(null);return; }
    try {
      const response = await fetch(`/api/marketplace/company?${buildSearchParams(requestedPage).toString()}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal:abort.signal });
      const payload = await response.json().catch(() => ({})) as SearchResponse;
      if(sequence!==loadSequence.current)return;
      if (!response.ok) { setLoads([]);setTotal(0);setGeneratedAt(null);setRegisterSummary(null);setError(friendlyError(payload, 'The marketplace search could not be completed.')); return; }
      setRegisterSummary(payload.summary??null);
      setLoads(payload.rows ?? []); setTotal(payload.total ?? 0); setPage(payload.page ?? requestedPage); setTotalPages(payload.totalPages ?? 1); setGeneratedAt(payload.generatedAt ?? null); setExpanded(new Set());
      if (remember) rememberSearch();
      if (filters.from && payload.radiusSearch && !payload.radiusSearch.fromResolved) setNotice('FROM could not be resolved as a UK postcode/outcode, so text matching was used instead of radius matching.');
      else if (filters.to && payload.radiusSearch && !payload.radiusSearch.toResolved) setNotice('TO could not be resolved as a UK postcode/outcode, so text matching was used instead of radius matching.');
    } catch { if(sequence===loadSequence.current){setLoads([]);setTotal(0);setGeneratedAt(null);setRegisterSummary(null);setError('The marketplace search could not be completed. Check your connection and retry.');} }
    finally { if(sequence===loadSequence.current)setLoading(false); }
  }, [buildSearchParams, companyId, filters.from, filters.loadType, filters.maxVehicle, filters.minVehicle, filters.to, fixtureData, getToken, rememberSearch, companyAdmin, quick, filters.pageSize]);
const loadListTab = useCallback(async (target: 'bids' | 'won') => {
    if (fixtureData) {
      if (target === 'bids') { setBids(fixtureData.bids ?? []); setTotal(fixtureData.bids?.length ?? 0); }
      else { setWon(fixtureData.won ?? []); setTotal(fixtureData.won?.length ?? 0); setWonLoadedFor(fixtureData.companyId); }
      setGeneratedAt(new Date().toISOString());setLoading(false);setError("");
      return;
    }
    if (!companyId) return; if(target==='won')setWonLoadedFor(null); setLoading(true); setError(''); setNotice(''); const token = await getToken(); if (!token) { setLoading(false); setError('Your session has expired. Sign in again.');setLoads([]);setRegisterSummary(null);return; }
    try { const params = new URLSearchParams({ companyId, view: target }); const response = await fetch(`/api/marketplace/company?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }); const payload = await response.json().catch(() => ({})) as ListResponse<BidRow | WonRow>; if (!response.ok) { setError(friendlyError(payload, target === 'bids' ? 'Your quotes could not be loaded.' : 'Won work could not be loaded.')); return; } if (target === 'bids') setBids((payload.rows ?? []) as BidRow[]); else { setWon((payload.rows ?? []) as WonRow[]); setWonLoadedFor(Array.isArray(payload.rows)&&payload.generatedAt?companyId:null); } setTotal(payload.total ?? 0); setGeneratedAt(payload.generatedAt ?? null); }
    catch { setError(target === 'bids' ? 'Your quotes could not be loaded. Check your connection and retry.' : 'Won work could not be loaded. Check your connection and retry.'); }
    finally { setLoading(false); }
  }, [companyId, fixtureData, getToken]);
const loadLoadsRef = useRef(loadLoads);
const loadListTabRef = useRef(loadListTab);
useEffect(() => { loadLoadsRef.current = loadLoads; }, [loadLoads]);
useEffect(() => { loadListTabRef.current = loadListTab; }, [loadListTab]);
const autoLoadsFilterKey = useMemo(() => JSON.stringify({
    quick,
    pageSize: filters.pageSize,
    fromRadius: filters.fromRadius,
    toRadius: filters.toRadius,
    loadType: filters.loadType,
    description: filters.description,
    vehicle: filters.vehicle,
    minVehicle: filters.minVehicle,
    maxVehicle: filters.maxVehicle,
    body: filters.body,
    freight: filters.freight,
    member: filters.member,
    postedWithinHours: filters.postedWithinHours,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    minBudget: filters.minBudget,
    maxBudget: filters.maxBudget,
  }), [filters, quick]);
useEffect(() => {
    if (!companyId) return;
    if (tab === 'loads') {
      if(companyAdmin){++loadSequence.current;loadAbort.current?.abort();setLoading(true);const timer=setTimeout(()=>void loadLoadsRef.current(1,false),180);return()=>clearTimeout(timer);}
      void loadLoadsRef.current(1,false);
    }
    else void loadListTabRef.current(tab);
  }, [autoLoadsFilterKey, companyId, tab, companyAdmin]);
const applyDefault = () => { if (!defaultKey) return; try { const saved = JSON.parse(localStorage.getItem(defaultKey) ?? 'null') as Partial<Filters> | null; if (saved) { setFilters({ ...DEFAULT_FILTERS, ...saved }); setPage(1); setNotice('Saved default search loaded. Press Search to refresh results.'); } else setNotice('No default marketplace search has been saved yet.'); } catch { setNotice('The saved default search could not be read.'); } };
const saveDefault = () => { if (!defaultKey) return; localStorage.setItem(defaultKey, JSON.stringify(filters)); setNotice('Default marketplace search saved for this company workspace.'); };
const clearFilters = () => { setFilters(companyAdmin?{...DEFAULT_FILTERS,minVehicle:"",maxVehicle:""}:DEFAULT_FILTERS);if(companyAdmin)setQuick(DEFAULT_REGISTER_FILTERS); setPage(1); setNotice('Filters cleared. Results will refresh automatically.'); };
const setFilter = (key: keyof Filters, value: string) => { setFilters((current) => ({ ...current, [key]: value })); setPage(1); };
const setVehicleRangeBoundary = (boundary: 'min' | 'max', nextIndex: number) => { setFilters((current) => { const last = Math.max(0, VEHICLE_SIZE_OPTIONS.length - 1); const minIndex = current.minVehicle ? Math.max(0, VEHICLE_SIZE_OPTIONS.findIndex((option) => option.value === current.minVehicle)) : 0; const maxIndex = current.maxVehicle ? Math.max(0, VEHICLE_SIZE_OPTIONS.findIndex((option) => option.value === current.maxVehicle)) : last; const safeIndex = Math.max(0, Math.min(last, nextIndex)); const nextMin = boundary === 'min' ? Math.min(safeIndex, maxIndex) : minIndex; const nextMax = boundary === 'max' ? Math.max(safeIndex, minIndex) : maxIndex; return { ...current, minVehicle: VEHICLE_SIZE_OPTIONS[nextMin]?.value ?? '', maxVehicle: nextMax >= last ? '' : (VEHICLE_SIZE_OPTIONS[nextMax]?.value ?? '') }; }); setPage(1); };
const toggleDescriptionFilter = (value: string) => setFilters((current) => { const allValues = DESCRIPTION_OPTIONS.filter(([item]) => item !== 'any').map(([item]) => item); const selected = current.description === 'any' ? [...allValues] : current.description.split(',').filter(Boolean); const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]; return { ...current, description: next.length === allValues.length ? 'any' : next.join(',') }; });
const applyDatePreset = (days: number | null) => { if (days == null) { setFilters((current) => ({ ...current, dateFrom: '', dateTo: '' })); setPage(1); return; } const start = new Date(); const end = new Date(); end.setDate(end.getDate() + days); const iso = (date: Date) => date.toISOString().slice(0, 10); setFilters((current) => ({ ...current, dateFrom: iso(start), dateTo: iso(end) })); setPage(1); };
const loadQuoteVehicles = useCallback(async (target: LoadRow) => {
    if (fixtureData?.vehicles) {
      setQuoteVehicles(fixtureData.vehicles);
      const requested = vehicleFamilyKey(vehicleLabel(target));
      const preferred = fixtureData.vehicles.find((vehicle) => vehicleFamilyKey(String(vehicle.type ?? '')) === requested);
      setQuoteVehicleId(preferred?.id ?? fixtureData.vehicles[0]?.id ?? '');
      return;
    }
    if (!companyId) return;
    setQuoteVehiclesLoading(true);
    try {
      const { data, error: vehicleError } = await supabase
        .from('vehicles')
        .select('id, reg_plate, type, make, model')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('reg_plate', { ascending: true });
      if (vehicleError) {
        setQuoteVehicles([]);
        setQuoteVehicleId('');
        return;
      }
      const vehicles = (data ?? []) as FleetVehicle[];
      setQuoteVehicles(vehicles);
      const requested = vehicleFamilyKey(vehicleLabel(target));
      const preferred = vehicles.find((vehicle) => vehicleFamilyKey(String(vehicle.type ?? '')) === requested);
      setQuoteVehicleId(preferred?.id ?? vehicles[0]?.id ?? '');
    } finally {
      setQuoteVehiclesLoading(false);
    }
  }, [companyId, fixtureData]);
const canQuoteLoad = (load: LoadRow) => companyAdmin
    ? canCompanyAdminQuote(load, companyId)
    : load.company_id !== companyId && (!load.myBid || ['withdrawn', 'rejected', 'unsuccessful'].includes(load.myBid.status));
const canCancelLoadQuote = (load: LoadRow) => canCompanyAdminCancelQuote(load,companyId);
const openQuote = (load: LoadRow) => {
    setBidTarget(load);
    const amount = Number(load.budget_amount);
    setQuoteAmount(Number.isFinite(amount) && amount > 0 ? String(amount) : '');
    setQuoteMessage('');
    setQuoteCurrency('GBP');
    setQuoteExtras([]);
    setQuoteVehicleId('');
    setError('');
    if (canQuoteLoad(load)) void loadQuoteVehicles(load);
  };
useEffect(() => {
    const autoOpenId = fixtureData?.autoOpenQuoteId;
    if (!autoOpenId || bidTarget?.id === autoOpenId) return;
    const target = fixtureData?.loads?.find((load) => load.id === autoOpenId);
    if (!target) return;
    setBidTarget(target);
    const amount = Number(target.budget_amount);
    setQuoteAmount(Number.isFinite(amount) && amount > 0 ? String(amount) : '');
    setQuoteMessage('');
    setQuoteCurrency('GBP');
    setQuoteExtras([]);
    setQuoteVehicles(fixtureData?.vehicles ?? []);
    const requested = vehicleFamilyKey(vehicleLabel(target));
    const preferred = fixtureData?.vehicles?.find((vehicle) => vehicleFamilyKey(String(vehicle.type ?? '')) === requested);
    setQuoteVehicleId(preferred?.id ?? fixtureData?.vehicles?.[0]?.id ?? '');
    setError('');
  }, [bidTarget?.id, fixtureData]);
const submitQuote = async (meta?: MarketplaceQuoteMeta) => {
    if (!companyId || !bidTarget || working || !canQuoteLoad(bidTarget)) return;
    if (fixtureData) { setError('Isolated preview: commercial submissions are disabled.'); return; }
    const baseAmount = Number(quoteAmount);
    const extrasTotal = quoteExtras.reduce((sum, extra) => {
      const value = Number(extra.amount);
      return sum + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
    const amount = baseAmount + extrasTotal;
    if (!Number.isFinite(baseAmount) || baseAmount <= 0 || amount <= 0) { setError('Enter a valid quote amount greater than 0.'); return; }
    const selectedVehicle = quoteVehicles.find((vehicle) => vehicle.id === quoteVehicleId) ?? null;
    const commercialContext = [
      selectedVehicle ? `Vehicle: ${selectedVehicle.reg_plate || 'No registration'}${selectedVehicle.type ? ` (${selectedVehicle.type.replace(/_/g, ' ')})` : ''}` : null,
      ...quoteExtras
        .map((extra) => ({ extra, amount: Number(extra.amount) }))
        .filter(({ amount: extraAmount }) => Number.isFinite(extraAmount) && extraAmount > 0)
        .map(({ extra, amount: extraAmount }) => `${QUOTE_EXTRA_OPTIONS.find((option) => option.value === extra.kind)?.label ?? extra.kind}: ${quoteCurrencySymbol}${extraAmount.toFixed(2)}`),
      ...(companyAdmin && meta ? [`Service: ${meta.service}`, `ETA to collection: ${meta.etaToCollection}`, `Requested validity: ${meta.validityHours} hours (not an automatic expiry)`] : []),
      quoteMessage.trim() || null,
    ].filter(Boolean).join('\n');
    setWorking(true); setError(''); const token = await getToken(); if (!token) { setWorking(false); setError('Your session has expired. Sign in again.'); return; }
    try { const response = await fetch('/api/marketplace/company', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit_bid', companyId, jobId: bidTarget.id, amount, currency: quoteCurrency, message: commercialContext || null }) }); const payload = await response.json().catch(() => ({})) as { error?: string; referenceId?: string }; if (!response.ok) { setError(friendlyError(payload, 'The quote could not be submitted.')); window.dispatchEvent(new Event(WORKSPACE_READINESS_CHANGED)); return; } setBidTarget(null); setQuoteAmount(''); setQuoteMessage(''); setQuoteExtras([]); setQuoteVehicleId(''); setNotice('Quote submitted successfully.'); await loadLoads(page, false); }
    catch { setError('The quote could not be submitted. Check your connection and retry.'); } finally { setWorking(false); }
  };
const withdrawQuote = async (bidId: string) => {
    if (!companyId || working) return;
    if (fixtureData) { setError('Isolated preview: commercial withdrawals are disabled.'); return; }
    setWorking(true); setError(''); const token = await getToken(); if (!token) { setWorking(false); setError('Your session has expired. Sign in again.'); return; }
    try { const response = await fetch('/api/marketplace/company', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'withdraw_bid', companyId, bidId }) }); const payload = await response.json().catch(() => ({})) as { error?: string; referenceId?: string }; if (!response.ok) { setError(friendlyError(payload, 'The quote could not be withdrawn.')); return; } if (tab === 'loads') { setBidTarget(null); await loadLoads(page, false); } else await loadListTab('bids'); setNotice('Quote withdrawn.'); }
    catch { setError('The quote could not be withdrawn. Check your connection and retry.'); } finally { setWorking(false); }
  };
const updateQuoteLifecycle = async (
    bidId: string,
    action: 'archive_bidder' | 'unarchive_bidder',
  ) => {
    if (fixtureData) { setError('Isolated preview: commercial quote changes are disabled.'); return; }
    setWorking(true);
    setError('');
    const token = await getToken();
    if (!token) {
      setWorking(false);
      setError('Your session has expired. Sign in again.');
      return;
    }
    try {
      const response = await fetch(`/api/workspace/bids/${encodeURIComponent(bidId)}/lifecycle`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string; auditWarning?: string | null };
      if (!response.ok) {
        setError(payload.error || 'Quote lifecycle could not be updated.');
        return;
      }
      setNotice(payload.auditWarning || 'Quote lifecycle updated successfully.');
      await loadListTab('bids');
    } catch {
      setError('Quote lifecycle could not be updated. Check your connection and retry.');
    } finally {
      setWorking(false);
    }
  };
const quoteBookedByOptions = useMemo(() => Array.from(new Set(bids.map((bid) => bid.job?.posterName).filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b)), [bids]);
const quoteStage = useCallback((bid: BidRow) => companyAdmin ? companyAdminQuoteStage(bid) : bidStage(bid), [companyAdmin]);
const quoteAmountOf = (bid: BidRow) => companyAdmin ? companyAdminBidAmount(bid) : bidAmount(bid);
const visibleBids = useMemo(() => bids.filter((bid) => {
    const stage = quoteStage(bid);
    const stateMatch = quoteStateView === 'all' ? true
      : quoteStateView === 'awarded' ? stage === 'accepted'
      : quoteStateView === 'expired' ? stage === 'expired'
      : quoteStateView === 'lost' ? stage === 'unsuccessful'
      : quoteStateView === 'received'
      ? false
      : quoteStateView === 'submitted'
        ? ['submitted', 'viewed', 'shortlisted'].includes(stage)
        : quoteStateView === 'archived'
          ? ['archived', 'accepted'].includes(stage)
          : ['unsuccessful', 'withdrawn', 'expired'].includes(stage);
    if (!stateMatch) return false;
    if (companyAdmin && (!companyId || bid.company_id !== companyId)) return false;
    const needle = quoteSearch.trim().toLowerCase();
    if (needle && ![bid.job_id, bid.job?.pickup_location, bid.job?.pickup_postcode, bid.job?.delivery_location, bid.job?.delivery_postcode, bid.job?.posterName, bid.job?.posterMemberCode].some(v => String(v ?? '').toLowerCase().includes(needle))) return false;
    if (!withinQuoteWindow(bid.job?.pickup_datetime, appliedQuoteFilters.pickupWithin)) return false;
    if (!withinQuoteWindow(bid.job?.delivery_datetime, appliedQuoteFilters.deliveryWithin)) return false;
    const refNeedle = appliedQuoteFilters.loadRef.trim().toLowerCase();
    if (refNeedle && ![bid.job_id, bid.job?.id].filter(Boolean).join(' ').toLowerCase().includes(refNeedle)) return false;
    const bookedByNeedle = appliedQuoteFilters.bookedBy.trim().toLowerCase();
    if (bookedByNeedle && ![bid.job?.posterName, bid.job?.posterMemberCode].filter(Boolean).join(' ').toLowerCase().includes(bookedByNeedle)) return false;
    return true;
  }), [appliedQuoteFilters, bids, quoteStateView, companyAdmin, companyId, quoteSearch, quoteStage]);
const allVisibleQuotesExpanded = visibleBids.length > 0 && visibleBids.every((bid) => expandedQuotes.has(bid.id));
const toggleAllVisibleQuotes = () => setExpandedQuotes((current) => {
    const next = new Set(current);
    for (const bid of visibleBids) {
      if (allVisibleQuotesExpanded) next.delete(bid.id);
      else next.add(bid.id);
    }
    return next;
  });
const visibleLoads = loads;
const loadsForExpansion = visibleLoads;
const mapLoads = useMemo(() => visibleLoads.map((load) => ({ id: load.id, pickupLabel: routeLabel(load.pickup_location, load.pickup_postcode), pickupPostcode: load.pickup_postcode, deliveryLabel: routeLabel(load.delivery_location, load.delivery_postcode), deliveryPostcode: load.delivery_postcode, vehicleLabel: vehicleLabel(load), posterName: load.posterName, pickupAt: load.pickup_datetime, postedAt: load.exchange_posted_at })), [visibleLoads]);
const allVisibleExpanded = loadsForExpansion.length > 0 && loadsForExpansion.every((load) => expanded.has(load.id));
const toggleExpandAll = () => setExpanded((current) => { const next = new Set(current); for (const load of loadsForExpansion) { if (allVisibleExpanded) next.delete(load.id); else next.add(load.id); } return next; });
const quoteExtrasTotal = quoteExtras.reduce((sum, extra) => {
    const value = Number(extra.amount);
    return sum + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);
const quoteBaseAmount = Number(quoteAmount);
const quoteTotal = (Number.isFinite(quoteBaseAmount) && quoteBaseAmount > 0 ? quoteBaseAmount : 0) + quoteExtrasTotal;
const quoteCurrencySymbol = quoteCurrency === 'EUR' ? '€' : quoteCurrency === 'USD' ? '$' : '£';
const selectedQuoteVehicle = quoteVehicles.find((vehicle) => vehicle.id === quoteVehicleId) ?? null;
const postedLoadValue = (()=>{const currencies=new Set(loads.map(l=>l.currency||'GBP'));if(!loads.length)return money(0,'GBP');if(currencies.size!==1||loads.some(l=>l.budget_amount==null||String(l.budget_amount).trim()===''||!Number.isFinite(Number(l.budget_amount))))return null;return money(loads.reduce((sum,l)=>sum+Number(l.budget_amount),0),[...currencies][0]);})();
return { user, hasSupabaseSession, companyAdmin, companyId, tab, filters, setFilters, page, setPage, quick, setQuick, registerSummary, loads, bids, won, wonSearch, setWonSearch, wonLoadedFor, total, totalPages, loading, error, notice, setNotice, generatedAt, viewMode, setViewMode, advancedSearchOpen, setAdvancedSearchOpen, expanded, setExpanded, recentSearches, memberTarget, setMemberTarget, bidTarget, setBidTarget, quoteAmount, setQuoteAmount, quoteMessage, setQuoteMessage, quoteCurrency, setQuoteCurrency, quoteVehicles, quoteVehiclesLoading, quoteVehicleId, setQuoteVehicleId, quoteExtras, setQuoteExtras, quoteStateView, setQuoteStateView, quoteFilters, setQuoteFilters, quoteSearch, setQuoteSearch, setAppliedQuoteFilters, expandedQuotes, setExpandedQuotes, working, loadLoads, loadListTab, applyDefault, saveDefault, clearFilters, setFilter, setVehicleRangeBoundary, toggleDescriptionFilter, applyDatePreset, canQuoteLoad, canCancelLoadQuote, openQuote, submitQuote, withdrawQuote, updateQuoteLifecycle, quoteBookedByOptions, quoteStage, quoteAmountOf, visibleBids, allVisibleQuotesExpanded, toggleAllVisibleQuotes, visibleLoads, mapLoads, allVisibleExpanded, toggleExpandAll, quoteExtrasTotal, quoteTotal, quoteCurrencySymbol, selectedQuoteVehicle, postedLoadValue };
}
export type MarketplaceController = ReturnType<typeof useCompanyMarketplaceController>;

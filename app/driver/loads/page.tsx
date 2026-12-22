'use client';


import { OperationalExpandAllControl } from '../../components/workspace/OperationalExpandAllControl';

import WorkspaceRestrictionBanner from '../../components/workspace/WorkspaceRestrictionBanner';
import { WORKSPACE_READINESS_CHANGED } from '../../../lib/workspaceReadiness';

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import { isSupabaseConfigured } from '../../../lib/supabaseClient';
import { readRouteAuthHeader } from '../../../lib/routeAuthCookie';
import MarketplaceQuoteModal, { type MarketplaceQuoteSubmitPayload } from '../_components/MarketplaceQuoteModal';
import MarketplaceLoadMap from '../../components/workspace/MarketplaceLoadMap';
import {usePublicPickupRadius} from '../../try-xdrive-demo/components/usePublicPickupRadius';
import { useVisibleRefresh } from '../../components/workspace/useVisibleRefresh';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import HerculesMarketplace, { marketplacePageFilter, type MarketplaceCard } from '../../components/workspace/hercules/original/routes/_app/marketplace';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../components/workspace/hercules/original/components/ui/native-select';
import { DEFAULT_REGISTER_FILTERS, type RegisterQuickFilters, type RegisterSummary } from '../../../lib/marketplaceRegister';
import { ActionButton, WorkspaceDialog } from '../../components/workspace/WorkspaceUI';
import { marketplacePage } from '../_components/marketplacePagination';
import { offeredQuoteLabel } from '../_components/ownerLoadQuoteState';
import { marketplaceLoadType } from '../_components/marketplaceLoadType';

type BidStatus = 'submitted' | 'accepted' | 'rejected' | 'withdrawn' | null;

type MarketplaceMember = {
  companyId: string;
  name: string;
  memberId: string | null;
  phone: string | null;
  memberType: string | null;
  memberSince: string | null;
  postedBy: string | null;
};

type MarketplaceLoad = {
  route_stops?: {sequence:number;stop_type:string;area:string;window_start:string|null;window_end:string|null}[];
  id: string;
  company_id: string;
  status: string;
  pickup_area: string;
  pickup_postcode_area: string | null;
  pickup_datetime: string | null;
  pickup_time_slot: string | null;
  delivery_area: string;
  delivery_postcode_area: string | null;
  delivery_datetime: string | null;
  delivery_time_slot: string | null;
  pickup_country_code: string | null;
  delivery_country_code: string | null;
  vehicle_type: string | null;
  requested_vehicle_type: string | null;
  requested_vehicle_label: string | null;
  cargo_type: string | null;
  requested_cargo_label: string | null;
  weight_kg: number | null;
  pallets: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  cargo_value_gbp: number | null;
  pallet_type: string | null;
  pallet_stackable: boolean | null;
  collection_forklift_available: boolean | null;
  collection_tail_lift_required: boolean | null;
  collection_handball_required: boolean | null;
  delivery_forklift_available: boolean | null;
  delivery_tail_lift_required: boolean | null;
  delivery_handball_required: boolean | null;
  handling_requirements: string[];
  service_mode: string | null;
  load_type?: string | null;
  loadType?: string | null;
  direct_delivery_required: boolean;
  distance_miles: number | null;
  distance_minutes: number | null;
  distance_to_pickup_miles: number | null;
  pickup_eta_minutes: number | null;
  is_fixed_price: boolean;
  budget_amount: number | null;
  currency: string;
  exchange_posted_at: string | null;
  hard_copy_pod: string | null;
  pod_required: boolean | null;
  payment_terms: string | null;
  public_quote_notes: string | null;
  member: MarketplaceMember;
  myBid: {
    id: string;
    created_at: string | null;
    updated_at: string | null;
    canWithdraw: boolean;
    status: BidStatus;
    amount: number | null;
    message: string | null;
  } | null;
};

type SortMode = 'date_desc' | 'date_asc' | 'price_desc' | 'price_asc';
type RegionFilter = 'any' | 'uk_roi' | 'euro';
type PostedWithinFilter = 'any' | '15m' | '30m' | '1h' | '2h' | '4h' | '8h' | '24h';
type JobTimingFilter = 'any' | 'same_day_timed' | 'same_day_non_timed' | 'next_day_timed' | 'next_day_non_timed';
type LoadTypeFilter = 'all' | 'on_demand' | 'regular_load' | 'daily_hire';
type PageSize = 10 | 25 | 50;

type SavedLoadFilters = {
  vehicleFilter: string;
  pickupFilter: string;
  pickupRadiusMiles: string;
  deliveryFilter: string;
  cargoFilter: string;
  weightMinFilter: string;
  dateFromFilter: string;
  dateToFilter: string;
  memberFilter: string;
  regionFilter: RegionFilter;
  postedWithinFilter: PostedWithinFilter;
  jobTimingFilter: JobTimingFilter;
  loadTypeFilter: LoadTypeFilter;
  sortBy: SortMode;
};

const LOAD_FILTER_STORAGE_KEY = 'xdrive.driver.loads.default-search.v1';

const VEHICLE_LABELS: Record<string, string> = {
  car: 'Car', van_small: 'Small Van', van_large: 'Large Van', swb_van: 'SWB Van', mwb_van: 'MWB Van', lwb_van: 'LWB Van', xlwb_van: 'XLWB Van',
  luton: 'Luton', luton_tail_lift: 'Luton Tail Lift', curtainside_van: 'Curtainside Van', truck_3_5t: '3.5T', truck_5t: '5T', truck_7_5t: '7.5T Truck',
  truck_12t: '12T', truck_18t: '18T Truck', truck_26t: '26T', artic: 'Artic', artic_44t_curtainsider: 'Artic 44T Curtainsider',
  artic_44t_box_trailer: 'Artic 44T Box Trailer', artic_44t_flatbed: 'Artic 44T Flatbed', artic_44t_refrigerated: 'Artic 44T Refrigerated',
  artic_44t_double_deck: 'Artic 44T Double Deck', hiab: 'Hiab', moffett: 'Moffett', adr_vehicle: 'ADR Vehicle', refrigerated_vehicle: 'Refrigerated Vehicle',
  temperature_controlled_vehicle: 'Temperature Controlled Vehicle',
};

function fmtDate(value: string | null) {
  if (!value) return 'TBC';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBC';
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function cxTimeParts(value: string | null, slot?: string | null) {
  if (!value) return { primary: 'ASAP', meta: '' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: 'TBC', meta: '' };
  const zoneRaw = new Intl.DateTimeFormat('en-GB', { timeZone:'Europe/London', timeZoneName:'short' }).formatToParts(date).find(part => part.type === 'timeZoneName')?.value ?? '';
  const zone = zoneRaw === 'GMT+0' ? 'GMT' : zoneRaw === 'GMT+1' ? 'BST' : zoneRaw;
  const window = slot?.trim() ?? '';
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d\s*[-\u2013]\s*(?:[01]\d|2[0-3]):[0-5]\d$/.test(window) ? window : date.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false});
  return {primary:clock, meta:' '+zone+' | '+date.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short'})};
}
function postedWithinMs(filter: PostedWithinFilter) {
  const values: Record<Exclude<PostedWithinFilter, 'any'>, number> = {
    '15m': 15 * 60 * 1000, '30m': 30 * 60 * 1000, '1h': 60 * 60 * 1000, '2h': 2 * 60 * 60 * 1000,
    '4h': 4 * 60 * 60 * 1000, '8h': 8 * 60 * 60 * 1000, '24h': 24 * 60 * 60 * 1000,
  };
  return filter === 'any' ? null : values[filter];
}
function isTimedLoad(load: MarketplaceLoad) {
  const values = [load.pickup_time_slot, load.delivery_time_slot].map((value) => String(value ?? '').trim().toUpperCase()).filter(Boolean);
  return values.some((value) => value !== 'ASAP');
}
function dateRelation(load: MarketplaceLoad) {
  if (!load.pickup_datetime || !load.delivery_datetime) return 'unknown';
  const pickup = new Date(load.pickup_datetime); const delivery = new Date(load.delivery_datetime);
  if (Number.isNaN(pickup.getTime()) || Number.isNaN(delivery.getTime())) return 'unknown';
  const pickupDate = `${pickup.getFullYear()}-${pickup.getMonth()}-${pickup.getDate()}`;
  const deliveryDate = `${delivery.getFullYear()}-${delivery.getMonth()}-${delivery.getDate()}`;
  return pickupDate === deliveryDate ? 'same_day' : 'next_day';
}
function matchesTiming(load: MarketplaceLoad, filter: JobTimingFilter) {
  if (filter === 'any') return true;
  const relation = dateRelation(load); const timed = isTimedLoad(load);
  if (filter === 'same_day_timed') return relation === 'same_day' && timed;
  if (filter === 'same_day_non_timed') return relation === 'same_day' && !timed;
  if (filter === 'next_day_timed') return relation === 'next_day' && timed;
  return relation === 'next_day' && !timed;
}
function loadType(load: MarketplaceLoad): Exclude<LoadTypeFilter, 'all'> {
  return marketplaceLoadType(load);
}
function isEuroLoad(load: MarketplaceLoad) {
  const pickup = String(load.pickup_country_code ?? 'GB').toUpperCase(); const delivery = String(load.delivery_country_code ?? 'GB').toUpperCase();
  return !['GB', 'IE'].includes(pickup) || !['GB', 'IE'].includes(delivery);
}
function dimensions(load: MarketplaceLoad) {
  const values = [load.length_cm, load.width_cm, load.height_cm];
  if (values.every((value) => value == null)) return null;
  return values.map((value) => value == null ? '—' : `${value}`).join(' × ') + ' cm';
}

/** Public area and postcode district, without repeating a district already in the area name. */
function areaLabel(area: string, district: string | null) {
  return [area, district].filter(Boolean).filter((value, index, all) => index === 0 || !String(all[0]).toUpperCase().endsWith(String(value).toUpperCase())).join(', ');
}
function isQuoted(load: MarketplaceLoad) {
  return Boolean(load.myBid?.status && load.myBid.status !== 'withdrawn');
}
function multiStopLabel(stops: NonNullable<MarketplaceLoad['route_stops']>) {
  if (stops.length <= 2) return null;
  const collections = stops.filter(stop => stop.stop_type === 'collection').length;
  const deliveries = stops.filter(stop => stop.stop_type === 'delivery').length;
  if (collections > 1 && deliveries > 1) return 'Multi-stop';
  return collections > 1 ? 'Multi-collection' : deliveries > 1 ? 'Multi-drop' : 'Multi-stop';
}
function budgetLabel(load: MarketplaceLoad) {
  if (load.budget_amount == null) return 'Not supplied';
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: /^[A-Z]{3}$/.test(load.currency || '') ? load.currency : 'GBP' }).format(load.budget_amount);
}
function marketplaceCard(load: MarketplaceLoad): MarketplaceCard {
  const pickup = cxTimeParts(load.pickup_datetime, load.pickup_time_slot);
  return {
    id: load.id, reference: 'XDL-' + load.id.slice(0, 8).toUpperCase(),
    origin: areaLabel(load.pickup_area, load.pickup_postcode_area), destination: areaLabel(load.delivery_area, load.delivery_postcode_area),
    region: load.pickup_postcode_area?.trim().toUpperCase().match(/^[A-Z]+/)?.[0] ?? '',
    vehicleType: load.requested_vehicle_label ?? (load.vehicle_type ? (VEHICLE_LABELS[load.vehicle_type] ?? load.vehicle_type.replace(/_/g, ' ')) : 'Any vehicle'),
    cargo: load.requested_cargo_label ?? load.cargo_type?.replace(/_/g, ' ') ?? 'Freight',
    postedBy: load.member.postedBy ?? load.member.name,
    collectionAt: load.pickup_datetime, collectionLabel: `${pickup.primary}${pickup.meta}`,
    weight: load.weight_kg != null ? `${load.weight_kg} kg` : 'Not supplied',
    distance: load.distance_miles != null ? `${load.distance_miles.toFixed(1)} mi loaded` : 'Distance not supplied',
    budget: budgetLabel(load), privateLabel: null,
    urgent: load.pickup_time_slot?.trim().toUpperCase() === 'ASAP', quoted: isQuoted(load),
  };
}
/** Figures cover every load matching the search filters, before the quick filters and paging. */
function registerSummary(loads: MarketplaceLoad[], cards: MarketplaceCard[]): RegisterSummary {
  const currencies = new Set(loads.map(load => load.currency || 'GBP'));
  const known = currencies.size <= 1 && loads.every(load => load.budget_amount != null && Number.isFinite(Number(load.budget_amount)));
  const [currency = 'GBP'] = currencies;
  return {
    live: cards.length, urgent: cards.filter(card => card.urgent).length, privateCount: 0, quoted: cards.filter(card => card.quoted).length,
    postedValue: known && /^[A-Z]{3}$/.test(currency) ? { amount: loads.reduce((sum, load) => sum + Number(load.budget_amount), 0), currency } : null,
    regions: [...new Set(cards.map(card => card.region).filter(Boolean))].sort(), vehicles: [...new Set(cards.map(card => card.vehicleType))].sort(),
  };
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="min-w-0 text-sm"><span className="block pb-1 text-muted-foreground">{label}</span>{children}</label>;
}

export default function AvailableLoadsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isOwnerDriver = resolveWorkspaceRole(user) === 'owner_driver';
  const [loads, setLoads] = useState<MarketplaceLoad[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [expandedLoadId, setExpandedLoadId] = useState<string | null>(null);
  const [expandAll, setExpandAll] = useState(false);
  const [bidLoadId, setBidLoadId] = useState<string | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [bidMessage, setBidMessage] = useState('');
  const [bidLoading, setBidLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<{ loadId: string; bidId: string } | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const withdrawInFlight = useRef(false);
  const mutationVersion = useRef(0);
  const [vehicleFilter, setVehicleFilter] = useState('any');
  const [pickupFilter, setPickupFilter] = useState('');
  const [pickupRadiusMiles, setPickupRadiusMiles] = useState('10');
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [cargoFilter, setCargoFilter] = useState('');
  const [weightMinFilter, setWeightMinFilter] = useState('');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('any');
  const [postedWithinFilter, setPostedWithinFilter] = useState<PostedWithinFilter>('any');
  const [jobTimingFilter, setJobTimingFilter] = useState<JobTimingFilter>('any');
  const [loadTypeFilter, setLoadTypeFilter] = useState<LoadTypeFilter>('all');
  const [loadWindowTab, setLoadWindowTab] = useState<'all' | 'on_demand' | 'same_day' | 'next_day'>('all');
  const [sortBy, setSortBy] = useState<SortMode>('date_desc');
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [page, setPage] = useState(1);
  const [quick, setQuick] = useState<RegisterQuickFilters>(DEFAULT_REGISTER_FILTERS);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const refreshInFlightRef = useRef(false);
  const refreshSequence = useRef(0);

  const getAuthHeader = useCallback(async () => readRouteAuthHeader(), []);

  const fetchLoads = useCallback(async ({ background = false, force = false }: { background?: boolean; force?: boolean } = {}) => {
    if (!isSupabaseConfigured) { setLoads([]); setLoading(false); setRefreshing(false); return; }
    if (refreshInFlightRef.current && !force) return;
    const sequence=++refreshSequence.current;
    refreshInFlightRef.current = true;
    const versionAtStart = mutationVersion.current;
    if (background) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const auth = await getAuthHeader();
      if (!auth) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/driver/marketplace/loads', { headers: { Authorization: auth }, cache: 'no-store' });
      const payload = (await response.json().catch(() => ({}))) as { loads?: MarketplaceLoad[]; error?: string };
      if (!response.ok) throw new Error(payload.error || 'The live load board could not be loaded.');
      if (sequence === refreshSequence.current && versionAtStart === mutationVersion.current) { setLoads(payload.loads ?? []); setHasLoaded(true); }
    } catch (reason) {
      if (sequence !== refreshSequence.current) return;
      if (!background) setLoads([]);
      setError(reason instanceof Error ? reason.message : 'The live load board could not be loaded. Please refresh and try again.');
    } finally {
      if (sequence === refreshSequence.current) {
        refreshInFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [getAuthHeader]);

  useEffect(() => { void fetchLoads(); }, [fetchLoads]);
  useVisibleRefresh(
    () => fetchLoads({ background: true }),
    { intervalMs: 30_000, minGapMs: 2_500 },
  );
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOAD_FILTER_STORAGE_KEY); if (!raw) return;
      const saved = JSON.parse(raw) as Partial<SavedLoadFilters>;
      setVehicleFilter(saved.vehicleFilter ?? 'any'); setPickupFilter(saved.pickupFilter ?? ''); setPickupRadiusMiles(saved.pickupRadiusMiles ?? '10'); setDeliveryFilter(saved.deliveryFilter ?? '');
      setCargoFilter(saved.cargoFilter ?? ''); setWeightMinFilter(saved.weightMinFilter ?? ''); setDateFromFilter(saved.dateFromFilter ?? '');
      setDateToFilter(saved.dateToFilter ?? ''); setMemberFilter(saved.memberFilter ?? ''); setRegionFilter(saved.regionFilter ?? 'any');
      setPostedWithinFilter(saved.postedWithinFilter ?? 'any'); setJobTimingFilter(saved.jobTimingFilter ?? 'any'); setLoadTypeFilter(saved.loadTypeFilter ?? 'all'); setSortBy(saved.sortBy ?? 'date_desc'); setSaveAsDefault(true);
    } catch { window.localStorage.removeItem(LOAD_FILTER_STORAGE_KEY); }
  }, []);

  const publicPickupLocations = useMemo(
    () => loads.map(load => ({from: load.pickup_area + ' ' + (load.pickup_postcode_area ?? '')})),
    [loads],
  );
  const pickupRadius = usePublicPickupRadius(publicPickupLocations, pickupFilter, Boolean(pickupFilter.trim()));
  const searchedLoads = useMemo(() => {
    const pickupNeedle = pickupFilter.trim().toLowerCase(); const deliveryNeedle = deliveryFilter.trim().toLowerCase();
    const cargoNeedle = cargoFilter.trim().toLowerCase(); const memberNeedle = memberFilter.trim().toLowerCase(); const minWeight = Number(weightMinFilter);
    const fromDate = dateFromFilter ? new Date(`${dateFromFilter}T00:00:00`).getTime() : null;
    const toDate = dateToFilter ? new Date(`${dateToFilter}T23:59:59`).getTime() : null; const postedWindow = postedWithinMs(postedWithinFilter);
    const filtered = loads.filter((load) => {
      if (vehicleFilter !== 'any' && load.vehicle_type !== vehicleFilter) return false;
      const pickupSearch = `${load.pickup_area} ${load.pickup_postcode_area ?? ''}`.toLowerCase();
      const deliverySearch = `${load.delivery_area} ${load.delivery_postcode_area ?? ''}`.toLowerCase();
      const cargoSearch = `${load.cargo_type ?? ''} ${load.requested_cargo_label ?? ''} ${load.handling_requirements.join(' ')}`.toLowerCase();
      const memberSearch = `${load.member.name} ${load.member.memberId ?? ''} ${load.member.postedBy ?? ''} ${load.company_id} ${load.id}`.toLowerCase();
      if (pickupNeedle && pickupRadius.centre && !pickupRadius.withinRadius(pickupSearch,Number(pickupRadiusMiles))) return false;
      if (pickupNeedle && !pickupRadius.centre && !pickupSearch.includes(pickupNeedle)) return false;
      if (deliveryNeedle && !deliverySearch.includes(deliveryNeedle)) return false;
      if (cargoNeedle && !cargoSearch.includes(cargoNeedle)) return false;
      if (memberNeedle && !memberSearch.includes(memberNeedle)) return false;
      if (weightMinFilter.trim() && (!Number.isFinite(minWeight)||minWeight<0||load.weight_kg==null||!Number.isFinite(Number(load.weight_kg))||Number(load.weight_kg)<minWeight)) return false;
      if (regionFilter === 'uk_roi' && isEuroLoad(load)) return false;
      if (regionFilter === 'euro' && !isEuroLoad(load)) return false;
      if (loadTypeFilter !== 'all' && loadType(load) !== loadTypeFilter) return false;
      if (!matchesTiming(load, jobTimingFilter)) return false;
      if (postedWindow != null) {
        if (!load.exchange_posted_at) return false;
        const postedAt = new Date(load.exchange_posted_at).getTime();
        if (!Number.isFinite(postedAt) || postedAt > Date.now() || postedAt < Date.now() - postedWindow) return false;
      }
      if ((fromDate || toDate) && load.pickup_datetime) {
        const pickupTimestamp = new Date(load.pickup_datetime).getTime();
          if(!Number.isFinite(pickupTimestamp))return false;
        if (fromDate && pickupTimestamp < fromDate) return false;
        if (toDate && pickupTimestamp > toDate) return false;
      }
      if ((fromDate || toDate) && !load.pickup_datetime) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const dateA = new Date(a.exchange_posted_at ?? a.pickup_datetime ?? 0).getTime(); const dateB = new Date(b.exchange_posted_at ?? b.pickup_datetime ?? 0).getTime();
      const priceA = a.budget_amount ?? 0; const priceB = b.budget_amount ?? 0;
      switch (sortBy) { case 'date_asc': return dateA - dateB; case 'price_desc': return priceB - priceA; case 'price_asc': return priceA - priceB; default: return dateB - dateA; }
    });
  }, [cargoFilter, dateFromFilter, dateToFilter, deliveryFilter, jobTimingFilter, loadTypeFilter, loads, memberFilter, pickupFilter, pickupRadius, pickupRadiusMiles, postedWithinFilter, regionFilter, sortBy, vehicleFilter, weightMinFilter]);

  const cards = useMemo(() => searchedLoads.map(marketplaceCard), [searchedLoads]);
  const cardById = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const register = useMemo(() => registerSummary(searchedLoads, cards), [searchedLoads, cards]);
  const filteredLoads = useMemo(() => {
    const now = Date.now();
    return searchedLoads.filter(load => marketplacePageFilter(cardById.get(load.id)!, quick.filter, quick.search, quick.region, quick.vehicle, quick.when, now));
  }, [cardById, quick, searchedLoads]);

  useEffect(() => { setPage(1); setExpandAll(false); }, [vehicleFilter, pickupFilter, pickupRadiusMiles, deliveryFilter, cargoFilter, weightMinFilter, dateFromFilter, dateToFilter, memberFilter, regionFilter, postedWithinFilter, jobTimingFilter, loadTypeFilter, sortBy, pageSize]);
  const captureFilters = (): SavedLoadFilters => ({ vehicleFilter, pickupFilter, pickupRadiusMiles, deliveryFilter, cargoFilter, weightMinFilter, dateFromFilter, dateToFilter, memberFilter, regionFilter, postedWithinFilter, jobTimingFilter, loadTypeFilter, sortBy });
  const applySearch = () => { setPage(1); if (saveAsDefault) window.localStorage.setItem(LOAD_FILTER_STORAGE_KEY, JSON.stringify(captureFilters())); else window.localStorage.removeItem(LOAD_FILTER_STORAGE_KEY); };
  const clearFilters = () => {
    setPage(1); setExpandedLoadId(null); setExpandAll(false);
    setVehicleFilter('any'); setPickupFilter(''); setPickupRadiusMiles('10'); setDeliveryFilter(''); setCargoFilter(''); setWeightMinFilter(''); setDateFromFilter(''); setDateToFilter(''); setMemberFilter('');
    setRegionFilter('any'); setPostedWithinFilter('any'); setJobTimingFilter('any'); setLoadTypeFilter('all'); setLoadWindowTab('all'); setSortBy('date_desc'); setSaveAsDefault(false); setQuick(DEFAULT_REGISTER_FILTERS); window.localStorage.removeItem(LOAD_FILTER_STORAGE_KEY);
  };
  useEffect(() => {
    const resetLoads = () => {
      setVehicleFilter('any');
      setPickupFilter('');
      setPickupRadiusMiles('10');
      setDeliveryFilter('');
      setCargoFilter('');
      setWeightMinFilter('');
      setDateFromFilter('');
      setDateToFilter('');
      setMemberFilter('');
      setRegionFilter('any');
      setPostedWithinFilter('any');
      setJobTimingFilter('any');
      setLoadTypeFilter('all');
      setLoadWindowTab('all');
      setSortBy('date_desc');
      setQuick(DEFAULT_REGISTER_FILTERS);
      setPage(1);
      setPageSize(25);
      setViewMode('list');
      setExpandedLoadId(null);
      setExpandAll(false);
      setBidLoadId(null);
      setBidAmount('');
      setBidMessage('');
      setError('');
      setSuccessMsg('');
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('xdrive:loads-reselect', resetLoads);
    return () => window.removeEventListener('xdrive:loads-reselect', resetLoads);
  }, []);

  const openMarketplaceQuote = (loadId: string) => {
    const target = loads.find(load => load.id === loadId);
    if (!target || bidLoading || withdrawing) return;
    setExpandedLoadId(loadId); setBidLoadId(loadId);
    setBidAmount(target.budget_amount != null && target.budget_amount > 0 ? String(target.budget_amount) : '');
    setBidMessage(''); setError('');
  };
  const selectedQuoteLoad = loads.find(load => load.id === bidLoadId);
  const quoteReadOnly = Boolean(isOwnerDriver && selectedQuoteLoad?.myBid?.status && selectedQuoteLoad.myBid.status !== 'withdrawn');

  const handleBidSubmit = async (loadId: string, quote: MarketplaceQuoteSubmitPayload) => {
    if (bidLoading || quoteReadOnly || withdrawing) return;
    const amount = quote.totalAmount;
    if (!Number.isFinite(amount) || amount <= 0) { setError('Enter a valid quote amount greater than £0.'); return; }
    setBidLoading(true); setError('');
    try {
      const auth = await getAuthHeader();
      if (!auth) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/driver/bids', {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: loadId,
          amount,
          baseAmount: quote.baseAmount,
          additionalExtrasGbp: quote.additionalExtrasGbp,
          collectWithinMinutes: quote.collectWithinMinutes,
          message: quote.message,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; denialReasons?: string[]; success?: boolean; bidId?: string };
      if (!response.ok) { window.dispatchEvent(new Event(WORKSPACE_READINESS_CHANGED)); throw new Error(payload.error || 'Your quote could not be submitted.'); }
      if (payload.success !== true || !payload.bidId) throw Error('Quote result could not be verified. Refresh before trying again.');
      mutationVersion.current++;
      setLoads(current => current.map(load => load.id === loadId ? {...load, myBid: {id: payload.bidId!, status: 'submitted', amount, message: quote.message, created_at:null, updated_at:null, canWithdraw:false}} : load));
      setBidLoadId(null); setBidAmount(''); setBidMessage(''); setSuccessMsg('Quote submitted successfully.'); window.setTimeout(() => setSuccessMsg(''), 3500);
      await fetchLoads({ background: true, force: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your quote could not be submitted.');
    } finally {
      setBidLoading(false);
    }
  };

  const handleWithdrawQuote = async () => {
    if (!cancelTarget || withdrawInFlight.current || bidLoading) return;
    const target = cancelTarget;
    withdrawInFlight.current = true; setWithdrawing(true); setError(''); setSuccessMsg('');
    try {
      const auth = await getAuthHeader();
      if (!auth) throw Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/driver/bids/' + encodeURIComponent(target.bidId) + '/withdraw', { method: 'POST', headers: { Authorization: auth } });
      const payload = await response.json().catch(() => ({})) as { success?: boolean; status?: string; bidId?: string; error?: string };
      if (!response.ok || payload.success !== true || payload.status !== 'withdrawn' || payload.bidId !== target.bidId) throw Error(payload.error || 'Quote withdrawal could not be verified. Refresh and try again.');
      mutationVersion.current++;
      setLoads(current => current.map(load => load.id === target.loadId && load.myBid?.id === target.bidId ? {...load, myBid: {...load.myBid, status: 'withdrawn', canWithdraw:false}} : load));
      setCancelTarget(null); setSuccessMsg('Quote cancelled successfully.');
      await fetchLoads({background: true, force:true});
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The quote could not be cancelled.'); }
    finally { withdrawInFlight.current = false; setWithdrawing(false); }
  };

  const pagination = marketplacePage(filteredLoads.length, pageSize, page);
  const visibleLoads = filteredLoads.slice(pagination.start, pagination.end);
  useEffect(() => { if (page !== pagination.page) setPage(pagination.page); }, [page, pagination.page]);
  const navigatePage = (next: number) => { setPage(next); setExpandedLoadId(null); setExpandAll(false); };

  const mapLoads = useMemo(() => filteredLoads.map((load) => ({
    id: load.id,
    pickupLabel: load.pickup_area,
    pickupPostcode: load.pickup_postcode_area,
    deliveryLabel: load.delivery_area,
    deliveryPostcode: load.delivery_postcode_area,
    vehicleLabel: load.requested_vehicle_label ?? (load.vehicle_type ? (VEHICLE_LABELS[load.vehicle_type] ?? load.vehicle_type.replace(/_/g, ' ')) : 'Any vehicle'),
    posterName: load.member.postedBy ?? load.member.name,
    pickupAt: load.pickup_datetime,
    postedAt: load.exchange_posted_at,
  })), [filteredLoads]);

  const selectLoadWindowTab = (next: 'all' | 'on_demand' | 'same_day' | 'next_day') => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    if (next === 'next_day') date.setDate(date.getDate() + 1);
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    setLoadWindowTab(next);
    setLoadTypeFilter(next === 'on_demand' ? 'on_demand' : 'all');
    setDateFromFilter(next === 'same_day' || next === 'next_day' ? localDate : '');
    setDateToFilter(next === 'same_day' || next === 'next_day' ? localDate : '');
    setPage(1);
    setViewMode('list');
  };

  const openLoadDetails = (loadId: string) => router.push(`/driver/loads/${loadId}`);
  /** Row actions and expanded facts shown under each original marketplace card. */
  const loadDetails = (loadId: string) => {
    const load = loads.find(candidate => candidate.id === loadId);
    if (!load) return null;
    const expanded = expandAll || expandedLoadId === load.id;
    const quoted = isQuoted(load);
    const canCancel = isOwnerDriver && load.myBid?.status === 'submitted' && load.myBid.canWithdraw && load.myBid.id;
    const jobDistance = load.distance_miles != null ? `${load.distance_miles.toFixed(1)} miles${load.distance_minutes != null ? ` · ${Math.round(load.distance_minutes)} min` : ''}` : 'Not available';
    const toCollection = load.distance_to_pickup_miles != null ? `${load.distance_to_pickup_miles.toFixed(1)} miles${load.pickup_eta_minutes != null ? ` · ${Math.round(load.pickup_eta_minutes)} min` : ''}` : 'Not available';
    const delivery = cxTimeParts(load.delivery_datetime, load.delivery_time_slot);
    const stops = load.route_stops ?? [];
    const facts: [string, string][] = [
      ['Delivery', `${delivery.primary}${delivery.meta}`],
      ['Service', [multiStopLabel(stops), load.service_mode?.replace(/_/g, ' ') ?? (load.direct_delivery_required ? 'Deliver Direct' : 'Marketplace')].filter(Boolean).join(' / ')],
      ['Posted at', fmtDate(load.exchange_posted_at)],
      ['Member', [load.member.name, load.member.memberId ? `(${load.member.memberId})` : null].filter(Boolean).join(' ')],
      ['Job Distance', jobDistance],
      ['To Collection', toCollection],
      ['Packaging', load.requested_cargo_label ?? load.cargo_type?.replace(/_/g, ' ') ?? 'Freight'],
      ['Dimensions', dimensions(load) ?? 'Not supplied'],
      ['Payment Terms', load.payment_terms ?? 'Not supplied'],
      ['Hard copy POD', load.hard_copy_pod ?? 'No additional requirement'],
      ['Load Notes', load.public_quote_notes ?? 'No public quote notes supplied.'],
      ...(load.handling_requirements.length ? [['Requirements', load.handling_requirements.join(' · ')] as [string, string]] : []),
    ];
    return <div className="rounded-lg border bg-card p-3 text-sm">
      {quoted && load.myBid && <p role="status" className="pb-2">{offeredQuoteLabel(load.myBid)}{load.myBid.status === 'submitted' && !load.myBid.canWithdraw ? ' · Company quote' : ''}</p>}
      <div className="flex flex-wrap gap-2">
        {!quoted && <Button size="sm" disabled={bidLoading || withdrawing} onClick={() => openMarketplaceQuote(load.id)}>Quote Now</Button>}
        {canCancel && <Button size="sm" variant="outline" disabled={bidLoading || withdrawing} onClick={() => { setError(''); setCancelTarget({ loadId: load.id, bidId: load.myBid!.id }); }}>Cancel Quote</Button>}
        {quoted && isOwnerDriver && <Button size="sm" variant="outline" disabled={bidLoading || withdrawing} onClick={() => openMarketplaceQuote(load.id)}>View Quote</Button>}
        <Button size="sm" variant="outline" onClick={() => openLoadDetails(load.id)}>Load Details</Button>
        <Button size="sm" variant="outline" aria-expanded={expanded} aria-label={expanded ? 'Collapse load details' : 'Expand load details'} onClick={() => { if (expandAll) { setExpandAll(false); setExpandedLoadId(null); } else setExpandedLoadId(expanded ? null : load.id); }}>{expanded ? 'Hide' : 'More'}</Button>
      </div>
      {expanded && <dl className="mt-3 grid grid-cols-2 gap-2">
        {facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}
      </dl>}
      {stops.length > 2 && <details className="mt-3">
        <summary className="cursor-pointer font-medium">{stops.length - 2} intermediate {stops.length === 3 ? 'stop' : 'stops'} / {stops.length} total stops</summary>
        <ol className="space-y-2 pt-2">{stops.map((stop, index) => <li key={stop.sequence}><strong>{stop.stop_type === 'collection' ? 'Collection' : stop.stop_type === 'delivery' ? 'Delivery' : stop.stop_type} / {index === 0 ? areaLabel(load.pickup_area, load.pickup_postcode_area) : index === stops.length - 1 ? areaLabel(load.delivery_area, load.delivery_postcode_area) : stop.area}</strong><div>{stop.window_start ? fmtDate(stop.window_start) : 'Time not specified'}{stop.window_end ? ' - ' + fmtDate(stop.window_end) : ''}</div></li>)}</ol>
      </details>}
    </div>;
  };

  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <section data-hercules-driver-loads>
        <div className="hercules-original-surface">
          {successMsg && <p role="status" className="rounded-lg border p-3 text-sm">{successMsg}</p>}
          {error && <><p role="alert" className="rounded-lg border p-3 text-sm text-xd-danger">{error}</p><WorkspaceRestrictionBanner operation="quote" inline /></>}
          <HerculesMarketplace
            live={visibleLoads.map(load => cardById.get(load.id)!)}
            register={register} quick={quick} onQuickChange={next => { setQuick(next); setPage(1); setExpandAll(false); }}
            quotesHref="/driver/quotes" privateKnown={false}
            total={filteredLoads.length} complete loaded={hasLoaded && !(error && !loads.length)} loading={loading}
            postedValue={null} canPost={false} onPost={() => router.push('/driver/post-load')}
            onOpen={openLoadDetails}
            details={loadDetails}
            controls={<div className="space-y-2 border-b px-4 py-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Freight load categories">
                {([{id:'all',label:'All Live'},{id:'on_demand',label:'On Demand'},{id:'same_day',label:'Same Day'},{id:'next_day',label:'Next Day'}] as const).map(tab => {
                  const active = loadWindowTab === tab.id && (tab.id !== 'all' || loadTypeFilter === 'all');
                  return <Button key={tab.id} size="sm" variant={active ? 'default' : 'outline'} aria-pressed={active} onClick={() => selectLoadWindowTab(tab.id)}>{tab.label}</Button>;
                })}
                {(['regular_load','daily_hire'] as const).map(category =>
                  <Button key={category} size="sm" variant={loadTypeFilter === category ? 'default' : 'outline'} aria-pressed={loadTypeFilter === category}
                    onClick={() => { setLoadWindowTab('all'); setLoadTypeFilter(category); setDateFromFilter(''); setDateToFilter(''); setViewMode('list'); }}>
                    {category === 'regular_load' ? 'Regular Load' : 'Daily Hire'}
                  </Button>)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={viewMode === 'list' ? 'default' : 'outline'} aria-current={viewMode === 'list' ? 'true' : undefined} onClick={() => setViewMode('list')}>List View</Button>
                <Button size="sm" variant={viewMode === 'map' ? 'default' : 'outline'} aria-current={viewMode === 'map' ? 'true' : undefined} onClick={() => setViewMode('map')}>Interactive Freight Radar Map</Button>
                <OperationalExpandAllControl expanded={expandAll} disabled={!filteredLoads.length} onToggle={() => { setExpandAll((current) => !current); setExpandedLoadId(null); }} noun="loads" />
                <Button size="sm" variant="outline" disabled={loading || refreshing} onClick={() => void fetchLoads({ background: !loading })}>{refreshing ? 'Refreshing...' : 'Refresh'}</Button>
                {isOwnerDriver && <Button size="sm" variant="outline" onClick={() => router.push('/driver/posted-loads')}>My Posted Loads &amp; Drafts</Button>}
              </div>
            </div>}
            advanced={<details className="rounded-xl border bg-card p-4">
              <summary className="cursor-pointer text-sm font-medium">Search filters and saved search</summary>
              {pickupRadius.locating && <p role="status" className="pt-3 text-sm">Locating public pickup areas...</p>}
              {pickupRadius.unavailable && <p role="alert" className="pt-3 text-sm">Pickup postcode area could not be located.</p>}
              <div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Scope"><NativeSelect size="sm" value={regionFilter} onChange={(event) => setRegionFilter(event.target.value as RegionFilter)}><NativeSelectOption value="any">Any</NativeSelectOption><NativeSelectOption value="uk_roi">UK &amp; ROI</NativeSelectOption><NativeSelectOption value="euro">Euro</NativeSelectOption></NativeSelect></Field>
                <Field label="From (Town/Postcode)"><Input value={pickupFilter} onChange={(event) => setPickupFilter(event.target.value)} placeholder="Blackburn or BB1" /></Field>
                <Field label="Radius"><NativeSelect size="sm" aria-label="Collection radius" value={pickupRadiusMiles} onChange={(event) => setPickupRadiusMiles(event.target.value)}>{['5','10','20','30','50','100','200','300'].map(miles => <NativeSelectOption key={miles} value={miles}>{miles} mile</NativeSelectOption>)}</NativeSelect></Field>
                <Field label="To"><Input value={deliveryFilter} onChange={(event) => setDeliveryFilter(event.target.value)} placeholder="Enter destination" /></Field>
                <Field label="Vehicle Size"><NativeSelect size="sm" value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)}><NativeSelectOption value="any">Any exact / specialist</NativeSelectOption>{Object.entries(VEHICLE_LABELS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}</NativeSelect></Field>
                <Field label="Freight Type"><Input value={cargoFilter} onChange={(event) => setCargoFilter(event.target.value)} placeholder="Pallets, cartons, machinery" /></Field>
                <Field label="Member Name / ID"><Input value={memberFilter} onChange={(event) => setMemberFilter(event.target.value)} placeholder="Member name / ID" /></Field>
                <Field label="Job Timing"><NativeSelect size="sm" value={jobTimingFilter} onChange={(event) => setJobTimingFilter(event.target.value as JobTimingFilter)}><NativeSelectOption value="any">Any timing</NativeSelectOption><NativeSelectOption value="same_day_timed">Same Day - Timed</NativeSelectOption><NativeSelectOption value="same_day_non_timed">Same Day - Non Timed</NativeSelectOption><NativeSelectOption value="next_day_timed">Next Day - Timed</NativeSelectOption><NativeSelectOption value="next_day_non_timed">Next Day - Non Timed</NativeSelectOption></NativeSelect></Field>
                <Field label="Posted Within"><NativeSelect size="sm" value={postedWithinFilter} onChange={(event) => setPostedWithinFilter(event.target.value as PostedWithinFilter)}><NativeSelectOption value="any">All</NativeSelectOption><NativeSelectOption value="15m">15 minutes</NativeSelectOption><NativeSelectOption value="30m">30 minutes</NativeSelectOption><NativeSelectOption value="1h">1 hour</NativeSelectOption><NativeSelectOption value="2h">2 hours</NativeSelectOption><NativeSelectOption value="4h">4 hours</NativeSelectOption><NativeSelectOption value="8h">8 hours</NativeSelectOption><NativeSelectOption value="24h">24 hours</NativeSelectOption></NativeSelect></Field>
                <Field label="Pickup from"><Input type="date" value={dateFromFilter} onChange={(event) => setDateFromFilter(event.target.value)} /></Field>
                <Field label="Pickup to"><Input type="date" value={dateToFilter} onChange={(event) => setDateToFilter(event.target.value)} /></Field>
                <Field label="Minimum Weight"><Input type="number" min="0" value={weightMinFilter} onChange={(event) => setWeightMinFilter(event.target.value)} placeholder="kg" /></Field>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveAsDefault} onChange={(event) => setSaveAsDefault(event.target.checked)} />Save as Default</label>
                <Button size="sm" onClick={applySearch}>Search</Button>
                <Button size="sm" variant="outline" onClick={clearFilters}>Clear</Button>
              </div>
            </details>}
            pagination={<div className="flex flex-wrap items-center gap-3 border-t p-4 text-sm">
              <label>Items per Page <select aria-label="Loads per page" value={pageSize} onChange={(event) => { const next = Number(event.target.value) as PageSize; setPageSize(next); setPage(1); }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label>
              <span role="status" aria-live="polite">{viewMode === 'map' ? `${filteredLoads.length} map results` : filteredLoads.length ? `${pagination.start + 1}-${pagination.end} of ${filteredLoads.length}` : '0 results'}</span>
              {viewMode === 'list' && <div role="group" aria-label="Load results pagination" className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" aria-label="First page" disabled={!pagination.hasPrevious} onClick={() => navigatePage(1)}>First</Button>
                <Button size="sm" variant="outline" aria-label="Previous page" disabled={!pagination.hasPrevious} onClick={() => navigatePage(pagination.page - 1)}>Previous</Button>
                <Button size="sm" variant="outline" aria-label="Next page" disabled={!pagination.hasNext} onClick={() => navigatePage(pagination.page + 1)}>Next</Button>
                <Button size="sm" variant="outline" aria-label="Last page" disabled={!pagination.hasNext} onClick={() => navigatePage(pagination.pageCount)}>Last</Button>
              </div>}
            </div>}
            map={viewMode === 'map' ? () => <MarketplaceLoadMap
              loads={mapLoads}
              onQuote={(loadId) => { const index = filteredLoads.findIndex(load => load.id === loadId); if (index >= 0) navigatePage(Math.floor(index / pageSize) + 1); setViewMode('list'); openMarketplaceQuote(loadId); }}
              onDetails={openLoadDetails}
            /> : null}
          />
        </div>
        {cancelTarget && <WorkspaceDialog ariaLabel="Cancel marketplace quote" title="Cancel Quote" description="Withdraw this submitted quote from the marketplace?" dismissDisabled={withdrawing} onDismiss={() => {setCancelTarget(null);setError('');}} actions={<><ActionButton tone="secondary" disabled={withdrawing} onClick={() => {setCancelTarget(null);setError('');}}>Keep Quote</ActionButton><ActionButton tone="danger" disabled={withdrawing} onClick={() => void handleWithdrawQuote()}>{withdrawing ? 'Cancelling…' : 'Confirm Cancel Quote'}</ActionButton></>}>
          <p>This withdraws the quotation only. A booking offer must be declined in Bookings and accepted bookings cannot be cancelled here.</p>
          {error && <p role="alert">{error}</p>}
        </WorkspaceDialog>}
        <MarketplaceQuoteModal
          readOnlyBid={quoteReadOnly ? selectedQuoteLoad?.myBid ?? undefined : undefined}
          target={(() => {
            const load = loads.find((candidate) => candidate.id === bidLoadId);
            if (!load) return null;
            const vehicle = load.requested_vehicle_label
              ?? (load.vehicle_type ? (VEHICLE_LABELS[load.vehicle_type] ?? load.vehicle_type.replace(/_/g, ' ')) : 'Any vehicle');
            return {
              id: load.id,
              reference: "XDL-" + load.id.slice(0,8).toUpperCase(),
              distanceMiles: load.distance_miles, durationMinutes: load.distance_minutes,
              stops: (load.route_stops ?? []).map((s,i,all)=>({label: s.stop_type === "collection" ? "Collection" : "Delivery", area: i===0 ? [load.pickup_area,load.pickup_postcode_area].filter(Boolean).join(", ") : i===all.length-1 ? [load.delivery_area,load.delivery_postcode_area].filter(Boolean).join(", ") : s.area, when: s.window_start ? fmtDate(s.window_start)+(s.window_end ? " - "+fmtDate(s.window_end):"") : "Time not specified"})),
              memberName: load.member.postedBy ?? load.member.name,
              companyId: load.company_id, memberCode: load.member.memberId,
              pickup: `${load.pickup_area}${load.pickup_postcode_area ? `, ${load.pickup_postcode_area}` : ''}`,
              delivery: `${load.delivery_area}${load.delivery_postcode_area ? `, ${load.delivery_postcode_area}` : ''}`,
              pickupAt: load.pickup_datetime,
              deliveryAt: load.delivery_datetime,
              vehicle,
              pallets: load.pallets,
              weight: load.weight_kg != null ? `${load.weight_kg} kg` : null,
              dimensions: dimensions(load),
              cargo: load.requested_cargo_label ?? load.cargo_type,
              service: ((load.route_stops?.length ?? 0)>2 ? ((load.route_stops ?? []).filter(s=>s.stop_type==='collection').length>1 ? 'Multi-stop / ' : 'Multi-drop / ') : '') + (load.service_mode?.replace(/_/g, ' ') ?? 'On Demand'),
              notes: load.public_quote_notes,
              paymentTerms: load.payment_terms,
              hardPod: load.hard_copy_pod,
            };
          })()}
          amount={bidAmount}
          message={bidMessage}
          working={bidLoading}
          error={error}
          onAmountChange={setBidAmount}
          onMessageChange={setBidMessage}
          onSubmit={(payload) => {
            if (bidLoadId && !quoteReadOnly) void handleBidSubmit(bidLoadId, payload);
          }}
          onClose={() => {
            if (!bidLoading) {
              setBidLoadId(null);
              setBidAmount('');
              setBidMessage('');
            }
          }}
        />
      </section>
    </ProtectedRoute>
  );
}

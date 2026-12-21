import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import {
  getBearerToken,
  isSupabaseAdminConfigured,
  supabaseAdmin,
  supabaseValidator,
} from '../../_lib/supabaseAdmin';
import { operationalError } from '../../_lib/operationalError';
import {
  marketplaceNumber,
  marketplaceText,
  proposedPriceAmount,
  publicAreaLabel,
  publicOutcode,
  publicQuoteNotes,
  quoteSafeRequirementFlags,
} from '../../driver/_lib/marketplacePublic';
import { parseRegisterFilters, registerPage } from '../../../../lib/marketplaceRegister';
import { vehicleMatchesMarketplaceSizeRange } from '../../../../lib/vehicleSizeRange';
import { getStripeCommercialReadiness, stripeCommercialReadinessPayload } from '../../_lib/stripeCommercialReadiness';
import { areCompaniesBlocked, getBlockedCounterpartyCompanyIds } from '../../_lib/companyBlocks';
import { getCommercialLegalReadiness, commercialLegalReadinessPayload } from '../../_lib/commercialLegalReadiness';

const respond = (status: number, payload: Record<string, unknown>) =>
  NextResponse.json(payload, { status });

const OPERATOR_ROLES = new Set(['owner', 'admin', 'dispatcher', 'member', 'fleet_manager']);
const RADIUS_VALUES = new Set([10, 20, 30, 50, 100, 200, 300]);
const PAGE_SIZES = new Set([10, 25, 50]);

type Coordinates = { lat: number; lng: number };
type CompanyRef =
  | {
      name?: string | null;
      xd_id?: string | null;
      phone?: string | null;
      company_type?: string | null;
      created_at?: string | null;
    }
  | Array<{
      name?: string | null;
      xd_id?: string | null;
      phone?: string | null;
      company_type?: string | null;
      created_at?: string | null;
    }>
  | null;

type SearchLoadRow = Record<string, unknown> & {
  id: string;
  company_id: string | null;
  status: string | null;
  current_status: string | null;
  pickup_location: string | null;
  pickup_city: string | null;
  pickup_postcode: string | null;
  pickup_lat: number | string | null;
  pickup_lng: number | string | null;
  pickup_datetime: string | null;
  pickup_time_slot: string | null;
  delivery_location: string | null;
  delivery_city: string | null;
  delivery_postcode: string | null;
  delivery_lat: number | string | null;
  delivery_lng: number | string | null;
  delivery_datetime: string | null;
  delivery_time_slot: string | null;
  pickup_country_code: string | null;
  delivery_country_code: string | null;
  vehicle_type: string | null;
  requested_vehicle_type: string | null;
  requested_vehicle_label: string | null;
  cargo_type: string | null;
  requested_cargo_label: string | null;
  pallets: number | null;
  weight_kg: number | string | null;
  budget_amount: number | string | null;
  currency: string | null;
  is_fixed_price: boolean | null;
  payment_terms: string | null;
  hard_copy_pod: string | null;
  load_details: string | null;
  special_requirements: string | null;
  service_mode: string | null;
  load_type: string | null;
  direct_delivery_required: boolean | null;
  distance_miles: number | string | null;
  job_distance_miles: number | string | null;
  exchange_posted_at: string | null;
  exchange_expires_at: string | null;
  exchange_visibility: string | null;
  direct_invite_company_id: string | null;
  visibility_group_id: string | null;
  awarded_carrier_company_id?: string | null;
  companies: CompanyRef;
};

type BidRow = {
  id: string;
  job_id: string;
  company_id: string | null;
  amount: number | string | null;
  bid_price_gbp: number | string | null;
  currency: string | null;
  message: string | null;
  status: string;
  created_at: string;
};

const SEARCH_SELECT = [
  'id', 'company_id', 'status', 'current_status',
  'pickup_location', 'pickup_city', 'pickup_postcode', 'pickup_lat', 'pickup_lng', 'pickup_datetime', 'pickup_time_slot',
  'delivery_location', 'delivery_city', 'delivery_postcode', 'delivery_lat', 'delivery_lng', 'delivery_datetime', 'delivery_time_slot',
  'pickup_country_code', 'delivery_country_code',
  'vehicle_type', 'requested_vehicle_type', 'requested_vehicle_label',
  'cargo_type', 'requested_cargo_label', 'pallets', 'weight_kg',
  'budget_amount', 'currency', 'is_fixed_price', 'payment_terms', 'hard_copy_pod',
  'load_details', 'special_requirements',
  'collection_tail_lift_required', 'collection_forklift_available', 'collection_handball_required',
  'delivery_tail_lift_required', 'delivery_forklift_available', 'delivery_handball_required',
  'service_mode', 'load_type', 'direct_delivery_required', 'distance_miles', 'job_distance_miles',
  'exchange_posted_at', 'exchange_expires_at', 'exchange_visibility', 'direct_invite_company_id', 'visibility_group_id',
  'companies!jobs_company_id_fkey(name,xd_id,phone,company_type,created_at)',
].join(',');

const bidActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('submit_bid'),
    companyId: z.string().uuid(),
    jobId: z.string().uuid(),
    amount: z.number().finite().positive().max(1_000_000),
    currency: z.enum(['GBP', 'EUR', 'USD']).default('GBP'),
    message: z.string().trim().max(2000).optional().nullable(),
  }),
  z.object({
    action: z.literal('withdraw_bid'),
    companyId: z.string().uuid(),
    bidId: z.string().uuid(),
  }),
]);

function validCoordinates(lat: unknown, lng: unknown): Coordinates | null {
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  return Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
    ? { lat: parsedLat, lng: parsedLng }
    : null;
}

function postcodeKey(value: unknown) {
  return String(value ?? '').replace(/\s+/g, '').toUpperCase();
}

function companyInfo(value: CompanyRef) {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function exchangePostActive(value: unknown, nowMs = Date.now()) {
  const expiresAt = marketplaceText(value);
  if (!expiresAt) return true;
  const expires = new Date(expiresAt).getTime();
  return Number.isFinite(expires) && expires > nowMs;
}

function distanceMiles(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const earthMiles = 3958.8;
  const deltaLat = radians(to.lat - from.lat);
  const deltaLng = radians(to.lng - from.lng);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(deltaLng / 2) ** 2;
  return earthMiles * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function postcodeCoordinates(postcodes: unknown[]) {
  const unique = [...new Set(postcodes.map(postcodeKey).filter(Boolean))];
  const result = new Map<string, Coordinates>();
  if (unique.length === 0) return result;

  for (let offset = 0; offset < unique.length; offset += 100) try {
    const response = await fetch('https://api.postcodes.io/postcodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postcodes: unique.slice(offset, offset + 100) }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return result;
    const payload = await response.json() as {
      result?: Array<{ query?: string; result?: { latitude?: number; longitude?: number } | null }>;
    };
    for (const item of payload.result ?? []) {
      const coordinates = validCoordinates(item.result?.latitude, item.result?.longitude);
      if (coordinates) result.set(postcodeKey(item.query), coordinates);
    }
  } catch {
    // Private coordinates are used only server-side for radius matching.
  }

  return result;
}

function postcodeHint(value: string) {
  const normalized = value.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const full = normalized.match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/);
  if (full?.[1]) return { kind: 'postcode' as const, value: full[1].replace(/\s+/g, '') };
  const outcode = normalized.match(/\b([A-Z]{1,2}\d[A-Z\d]?)\b/);
  return outcode?.[1] ? { kind: 'outcode' as const, value: outcode[1] } : null;
}

async function resolveSearchCoordinates(value: string): Promise<Coordinates | null> {
  const hint = postcodeHint(value);
  if (!hint) return null;
  try {
    const endpoint = hint.kind === 'postcode'
      ? `https://api.postcodes.io/postcodes/${encodeURIComponent(hint.value)}`
      : `https://api.postcodes.io/outcodes/${encodeURIComponent(hint.value)}`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return null;
    const payload = await response.json() as { result?: { latitude?: number; longitude?: number } | null };
    return validCoordinates(payload.result?.latitude, payload.result?.longitude);
  } catch {
    return null;
  }
}

function relation(row: SearchLoadRow) {
  if (!row.pickup_datetime || !row.delivery_datetime) return 'unknown';
  const pickup = new Date(row.pickup_datetime);
  const delivery = new Date(row.delivery_datetime);
  if (Number.isNaN(pickup.getTime()) || Number.isNaN(delivery.getTime())) return 'unknown';
  const pickupDay = Date.UTC(pickup.getUTCFullYear(), pickup.getUTCMonth(), pickup.getUTCDate());
  const deliveryDay = Date.UTC(delivery.getUTCFullYear(), delivery.getUTCMonth(), delivery.getUTCDate());
  const days = Math.round((deliveryDay - pickupDay) / 86_400_000);
  return days === 0 ? 'same_day' : days === 1 ? 'next_day' : days >= 2 && days <= 5 ? '3_5_days' : 'other';
}

function timed(row: SearchLoadRow) {
  const slots = [row.pickup_time_slot, row.delivery_time_slot]
    .map((value) => String(value ?? '').trim().toUpperCase())
    .filter(Boolean);
  return slots.some((value) => value !== 'ASAP');
}

function jobDescription(row: SearchLoadRow) {
  if (row.direct_delivery_required) return 'deliver_direct';
  const service = String(row.service_mode ?? '').toLowerCase();
  if (service.includes('multi')) return 'multi_drop';
  const dateRelation = relation(row);
  if (dateRelation === 'same_day') return timed(row) ? 'same_day_timed' : 'same_day_non_timed';
  if (dateRelation === 'next_day') return timed(row) ? 'next_day_timed' : 'next_day_non_timed';
  if (dateRelation === '3_5_days') return '3_5_days';
  return 'other';
}

function loadType(row: SearchLoadRow) {
  const canonical = String(row.load_type ?? '').toLowerCase();
  if (canonical === 'daily_hire' || canonical === 'regular_load' || canonical === 'on_demand') return canonical;
  const service = String(row.service_mode ?? '').toLowerCase();
  if (service.includes('daily') || service.includes('hire')) return 'daily_hire';
  if (service.includes('regular')) return 'regular_load';
  return 'on_demand';
}

async function resolveCompanyOperator(request: NextRequest, companyId: string) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return { kind: 'config' as const };
  const token = getBearerToken(request);
  if (!token) return { kind: 'unauthorized' as const };

  const validator = supabaseValidator ?? supabaseAdmin;
  const { data: authData, error: authError } = await validator.auth.getUser(token);
  if (authError || !authData.user) return { kind: 'unauthorized' as const };

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from('company_memberships')
    .select('company_id, role_in_company, companies!inner(status)')
    .eq('company_id', companyId)
    .eq('user_id', authData.user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (membershipError) {
    return { kind: 'error' as const, cause: membershipError, userId: authData.user.id };
  }

  const role = String(membership?.role_in_company ?? '');
  const companyJoin = membership?.companies as unknown as
    | { status?: string | null }
    | Array<{ status?: string | null }>
    | null
    | undefined;
  const company = Array.isArray(companyJoin) ? companyJoin[0] : companyJoin;
  if (!membership || company?.status !== 'active' || !OPERATOR_ROLES.has(role)) {
    return { kind: 'forbidden' as const, userId: authData.user.id };
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role,status')
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (profileError) return { kind: 'error' as const, cause: profileError, userId: authData.user.id };
  if (role === 'fleet_manager' && profile?.status !== 'active') return { kind: 'forbidden' as const, userId: authData.user.id };
  if (String(profile?.role ?? '') === 'driver') return { kind: 'forbidden' as const, userId: authData.user.id };

  return { kind: 'ok' as const, userId: authData.user.id, companyId, role, profileStatus: profile?.status ?? null };
}

function authResponse(result: Awaited<ReturnType<typeof resolveCompanyOperator>>, context: string) {
  if (result.kind === 'config') {
    return operationalError({
      status: 503,
      message: 'Marketplace services are temporarily unavailable.',
      context: `${context}.config`,
      retryable: true,
    });
  }
  if (result.kind === 'unauthorized') return respond(401, { error: 'Your session has expired. Sign in again.' });
  if (result.kind === 'forbidden') return respond(403, { error: 'You do not have access to this company marketplace.' });
  if (result.kind === 'error') {
    return operationalError({
      status: 500,
      message: 'We could not verify your company access. Please try again.',
      context: `${context}.membership`,
      cause: result.cause,
      retryable: true,
    });
  }
  return null;
}

function publicSearchProjection(
  row: SearchLoadRow,
  distanceFromSearchOriginMiles: number | null,
  distanceToSearchDestinationMiles: number | null,
) {
  const company = companyInfo(row.companies);
  const requirements = quoteSafeRequirementFlags(row);
  return {
    id: row.id,
    company_id: row.company_id,
    status: row.status,
    current_status: row.current_status,
    pickup_location: marketplaceText(row.pickup_city) ?? publicAreaLabel(row.pickup_postcode, row.pickup_country_code, 'Collection area TBC'),
    pickup_postcode: publicOutcode(row.pickup_postcode),
    pickup_datetime: row.pickup_datetime,
    pickup_time_slot: row.pickup_time_slot,
    delivery_location: marketplaceText(row.delivery_city) ?? publicAreaLabel(row.delivery_postcode, row.delivery_country_code, 'Delivery area TBC'),
    delivery_postcode: publicOutcode(row.delivery_postcode),
    delivery_datetime: row.delivery_datetime,
    delivery_time_slot: row.delivery_time_slot,
    vehicle_type: row.vehicle_type,
    requested_vehicle_type: row.requested_vehicle_type,
    requested_vehicle_label: row.requested_vehicle_label,
    cargo_type: row.cargo_type,
    requested_cargo_label: row.requested_cargo_label,
    pallets: marketplaceNumber(row.pallets),
    weight_kg: marketplaceNumber(row.weight_kg),
    budget_amount: proposedPriceAmount(row.budget_amount),
    currency: marketplaceText(row.currency) ?? 'GBP',
    is_fixed_price: row.is_fixed_price === true,
    payment_terms: marketplaceText(row.payment_terms),
    hard_copy_pod: marketplaceText(row.hard_copy_pod),
    customer_reference: null,
    booking_reference: null,
    load_details: publicQuoteNotes(row.load_details),
    special_requirements: requirements.join(', ') || null,
    access_restrictions: null,
    exchange_posted_at: row.exchange_posted_at,
    exchange_visibility: row.exchange_visibility,
    direct_invite_company_id: row.direct_invite_company_id,
    posterName: company?.name ?? 'Marketplace member',
    posterMemberCode: company?.xd_id ?? null,
    posterPhone: company?.phone ?? null,
    posterMemberType: company?.company_type ?? null,
    posterMemberSince: company?.created_at ?? null,
    pickupCoordinates: null,
    deliveryCoordinates: null,
    distanceFromSearchOriginMiles,
    distanceToSearchDestinationMiles,
    journeyDistanceMiles: marketplaceNumber(row.job_distance_miles) ?? marketplaceNumber(row.distance_miles),
    jobDescription: jobDescription(row),
    loadType: loadType(row),
    direct_delivery_required: row.direct_delivery_required === true,
  };
}

async function searchLoads(request: NextRequest, companyId: string) {
  const { searchParams } = new URL(request.url);
  const fullRegister = searchParams.get('register') === 'hercules';
  const from = searchParams.get('from')?.trim() ?? '';
  const to = searchParams.get('to')?.trim() ?? '';
  const fromRadius = RADIUS_VALUES.has(Number(searchParams.get('fromRadius'))) ? Number(searchParams.get('fromRadius')) : 30;
  const toRadius = RADIUS_VALUES.has(Number(searchParams.get('toRadius'))) ? Number(searchParams.get('toRadius')) : 100;
  const vehicle = searchParams.get('vehicle')?.trim().toLowerCase() ?? '';
  const minVehicle = searchParams.get('minVehicle')?.trim().toLowerCase() ?? '';
  const maxVehicle = searchParams.get('maxVehicle')?.trim().toLowerCase() ?? '';
  const body = searchParams.get('body')?.trim().toLowerCase() ?? '';
  const freight = searchParams.get('freight')?.trim().toLowerCase() ?? '';
  const member = searchParams.get('member')?.trim().toLowerCase() ?? '';
  const description = searchParams.get('description')?.trim().toLowerCase() ?? '';
  const descriptions = description && description !== 'any' ? description.split(',').map((value) => value.trim()).filter(Boolean) : [];
  const requestedLoadType = searchParams.get('loadType')?.trim().toLowerCase() ?? 'all';
  const postedWithinHours = marketplaceNumber(searchParams.get('postedWithinHours'));
  const dateFrom = searchParams.get('dateFrom')?.trim() ?? '';
  const dateTo = searchParams.get('dateTo')?.trim() ?? '';
  const minBudget = marketplaceNumber(searchParams.get('minBudget'));
  const maxBudget = marketplaceNumber(searchParams.get('maxBudget'));
  const pageSize = PAGE_SIZES.has(Number(searchParams.get('pageSize'))) ? Number(searchParams.get('pageSize')) : 25;
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const { data: groupMemberships, error: groupMembershipError } = await supabaseAdmin!
    .from('network_group_members')
    .select('group_id,network_groups!inner(allow_load_visibility)')
    .eq('company_id', companyId)
    .eq('network_groups.allow_load_visibility', true);
  if (groupMembershipError) return respond(503, { error: 'Private Group load visibility could not be verified.' });
  const visibleGroupIds = [...new Set((groupMemberships ?? []).map((row) => String(row.group_id)).filter(Boolean))];
  const marketplaceVisibility = [
    'exchange_visibility.eq.exchange',
    `and(exchange_visibility.eq.direct,direct_invite_company_id.eq.${companyId})`,
    ...(visibleGroupIds.length ? [`and(exchange_visibility.eq.private_group,visibility_group_id.in.(${visibleGroupIds.join(',')}))`] : []),
  ].join(',');

  const buildQuery = () => {
  let query = supabaseAdmin!
    .from('jobs')
    .select(SEARCH_SELECT)
    .in('status', ['posted', 'quoted'])
    .not('exchange_posted_at', 'is', null)
    .is('awarded_carrier_company_id', null)
    .or(marketplaceVisibility);

  if (vehicle) {
    query = query.or(`vehicle_type.ilike.%${vehicle}%,requested_vehicle_type.ilike.%${vehicle}%,requested_vehicle_label.ilike.%${vehicle}%`);
  }
  if (freight) query = query.or(`cargo_type.ilike.%${freight}%,requested_cargo_label.ilike.%${freight}%`);
  if (minBudget !== null) query = query.gte('budget_amount', minBudget);
  if (maxBudget !== null) query = query.lte('budget_amount', maxBudget);
  if (dateFrom) query = query.gte('pickup_datetime', `${dateFrom}T00:00:00`);
  if (dateTo) query = query.lte('pickup_datetime', `${dateTo}T23:59:59`);
  if (postedWithinHours !== null && postedWithinHours > 0) {
    query = query.gte('exchange_posted_at', new Date(Date.now() - postedWithinHours * 3_600_000).toISOString());
  }

    return query;
  };
  // Keyset traversal avoids shifts caused by inserts or deletes before an offset.
  // Concurrent changes are not a database snapshot; results are a live register.
  const readRows = async () => {
    if (!fullRegister) return await buildQuery().order('exchange_posted_at', { ascending: false }).limit(250);
    const collected: SearchLoadRow[] = [];
    let cursor: string | null = null;
    const deadline = Date.now() + 15000;
    for (;;) {
      if (request.signal.aborted || Date.now() > deadline) return { data:null,error:{message:'Complete marketplace scan timed out; no partial totals returned.'} };
      let next = buildQuery().order('id',{ascending:true}).limit(250);
      if (cursor) next = next.gt('id',cursor);
      const result = await next.abortSignal(request.signal);
      if (result.error) return { data:null,error:result.error };
      const batch=(result.data??[]) as unknown as SearchLoadRow[];
      collected.push(...batch);
      if(batch.length<250) {
        collected.sort((a,b)=>String(b.exchange_posted_at??'').localeCompare(String(a.exchange_posted_at??''))||a.id.localeCompare(b.id));
        return {data:collected,error:null};
      }
      const last=batch[batch.length-1].id;
      if(!last||last===cursor)return {data:null,error:{message:'Marketplace scan cursor did not advance.'}};
      cursor=last;
    }
  };
  const { data, error } = await readRows();
  if (error) {
    return operationalError({
      message: 'The marketplace search could not be completed. Please retry.',
      context: `marketplace.company.search.company:${companyId}`,
      cause: error,
      retryable: true,
    });
  }

  const blockedResult = await getBlockedCounterpartyCompanyIds(supabaseAdmin!, companyId);
  if (blockedResult.error) {
    return operationalError({
      status: 503,
      message: 'Marketplace member-block preferences could not be verified.',
      context: 'marketplace.company.search.member-blocks',
      cause: { message: blockedResult.error },
      retryable: true,
    });
  }

  const rows = ((data ?? []) as unknown as SearchLoadRow[])
    .filter((row) => !row.company_id || !blockedResult.ids.has(String(row.company_id)))
    .filter((row) => exchangePostActive(row.exchange_expires_at));
  const geocoded = (!fullRegister || from || to) ? await postcodeCoordinates([
    ...rows.map((row) => row.pickup_postcode),
    ...rows.map((row) => row.delivery_postcode),
  ]) : new Map<string, Coordinates>();
  const [fromCoordinates, toCoordinates] = await Promise.all([
    from ? resolveSearchCoordinates(from) : Promise.resolve(null),
    to ? resolveSearchCoordinates(to) : Promise.resolve(null),
  ]);
  const fromNeedle = from.toLowerCase();
  const toNeedle = to.toLowerCase();

  const enriched = rows.map((row) => {
    const pickupCoordinates = validCoordinates(row.pickup_lat, row.pickup_lng)
      ?? geocoded.get(postcodeKey(row.pickup_postcode))
      ?? null;
    const deliveryCoordinates = validCoordinates(row.delivery_lat, row.delivery_lng)
      ?? geocoded.get(postcodeKey(row.delivery_postcode))
      ?? null;
    const fromMiles = fromCoordinates && pickupCoordinates ? distanceMiles(fromCoordinates, pickupCoordinates) : null;
    const toMiles = toCoordinates && deliveryCoordinates ? distanceMiles(toCoordinates, deliveryCoordinates) : null;
    return publicSearchProjection(
      row,
      fromMiles == null ? null : Number(fromMiles.toFixed(1)),
      toMiles == null ? null : Number(toMiles.toFixed(1)),
    );
  });

  const filtered = enriched.filter((row) => {
    const pickupText = `${row.pickup_location ?? ''} ${row.pickup_postcode ?? ''}`.toLowerCase();
    const deliveryText = `${row.delivery_location ?? ''} ${row.delivery_postcode ?? ''}`.toLowerCase();
    const bodyText = `${row.vehicle_type ?? ''} ${row.requested_vehicle_type ?? ''} ${row.requested_vehicle_label ?? ''} ${row.special_requirements ?? ''}`.toLowerCase();
    const memberText = `${row.posterName} ${row.posterMemberCode ?? ''} ${row.company_id ?? ''} ${row.id}`.toLowerCase();
    const comparableVehicle = row.requested_vehicle_type ?? row.vehicle_type ?? row.requested_vehicle_label;

    if (fromNeedle) {
      if (fromCoordinates) {
        if (row.distanceFromSearchOriginMiles == null || row.distanceFromSearchOriginMiles > fromRadius) return false;
      } else if (!pickupText.includes(fromNeedle)) return false;
    }
    if (toNeedle) {
      if (toCoordinates) {
        if (row.distanceToSearchDestinationMiles == null || row.distanceToSearchDestinationMiles > toRadius) return false;
      } else if (!deliveryText.includes(toNeedle)) return false;
    }
    if ((minVehicle || maxVehicle) && !vehicleMatchesMarketplaceSizeRange(comparableVehicle, minVehicle, maxVehicle)) return false;
    if (body && !bodyText.includes(body)) return false;
    if (member && !memberText.includes(member)) return false;
    if (descriptions.length > 0 && !descriptions.includes(row.jobDescription)) return false;
    if (requestedLoadType !== 'all' && row.loadType !== requestedLoadType) return false;
    return true;
  });

  const jobIds = filtered.map((row) => row.id);
  const bidsByJobId = new Map<string, BidRow>();
  for (let offset = 0; offset < jobIds.length; offset += 100) {
    const { data: myBids, error: bidsError } = await supabaseAdmin!
      .from('job_bids')
      .select('id, job_id, company_id, amount, bid_price_gbp, currency, message, status, viewed_at, shortlisted_at, poster_archived_at, bidder_archived_at, created_at')
      .eq('company_id', companyId)
      .in('job_id', jobIds.slice(offset, offset + 100)).order('created_at', { ascending: true }).order('id', { ascending: true });
    if (bidsError) {
      return operationalError({
        message: 'The marketplace loaded, but your quote status could not be checked. Please retry.',
        context: `marketplace.company.search-bids.company:${companyId}`,
        cause: bidsError,
        retryable: true,
      });
    }
    for (const bid of (myBids ?? []) as unknown as BidRow[]) bidsByJobId.set(bid.job_id, bid);
  }

  const withBids = filtered.map((row) => ({ ...row, myBid: bidsByJobId.get(row.id) ?? null }));
  const register = fullRegister ? registerPage(withBids, parseRegisterFilters(searchParams), companyId, Date.now(), page, pageSize) : null;
  const total = register?.total ?? withBids.length;
  const start = (page - 1) * pageSize;

  return respond(200, {
    view: 'loads',
    rows: register?.rows ?? withBids.slice(start, start + pageSize),
    ...(register ? { summary: register.summary } : {}),
    total,
    page: register?.page ?? page,
    pageSize,
    totalPages: register?.totalPages ?? Math.max(1, Math.ceil(total / pageSize)),
    radiusSearch: {
      fromResolved: Boolean(fromCoordinates),
      toResolved: Boolean(toCoordinates),
      fromRadius,
      toRadius,
    },
    generatedAt: new Date().toISOString(),
  });
}

function bidJobProjection(row: Record<string, unknown>, companyId: string) {
  const company = companyInfo((row.companies ?? null) as CompanyRef);
  const awardedToViewer = marketplaceText(row.awarded_carrier_company_id) === companyId;
  return {
    id: marketplaceText(row.id),
    pickup_location: awardedToViewer
      ? marketplaceText(row.pickup_location)
      : publicAreaLabel(row.pickup_postcode, row.pickup_country_code, 'Collection area TBC'),
    pickup_postcode: awardedToViewer ? marketplaceText(row.pickup_postcode) : publicOutcode(row.pickup_postcode),
    delivery_location: awardedToViewer
      ? marketplaceText(row.delivery_location)
      : publicAreaLabel(row.delivery_postcode, row.delivery_country_code, 'Delivery area TBC'),
    delivery_postcode: awardedToViewer ? marketplaceText(row.delivery_postcode) : publicOutcode(row.delivery_postcode),
    pickup_datetime: marketplaceText(row.pickup_datetime),
    pickup_time_slot: marketplaceText(row.pickup_time_slot),
    delivery_datetime: marketplaceText(row.delivery_datetime),
    delivery_time_slot: marketplaceText(row.delivery_time_slot),
    vehicle_type: marketplaceText(row.vehicle_type),
    requested_vehicle_label: marketplaceText(row.requested_vehicle_label),
    requested_cargo_label: marketplaceText(row.requested_cargo_label),
    cargo_type: marketplaceText(row.cargo_type),
    pallets: proposedPriceAmount(row.pallets),
    weight_kg: proposedPriceAmount(row.weight_kg),
    length_cm: proposedPriceAmount(row.length_cm),
    width_cm: proposedPriceAmount(row.width_cm),
    height_cm: proposedPriceAmount(row.height_cm),
    status: marketplaceText(row.status),
    current_status: marketplaceText(row.current_status),
    budget_amount: proposedPriceAmount(row.budget_amount),
    currency: marketplaceText(row.currency) ?? 'GBP',
    service_mode: marketplaceText(row.service_mode),
    direct_delivery_required: row.direct_delivery_required === true,
    load_details: publicQuoteNotes(marketplaceText(row.load_details)),
    special_requirements: marketplaceText(row.special_requirements),
    exchange_posted_at: marketplaceText(row.exchange_posted_at),
    posterName: company?.name ?? 'Marketplace member',
    posterMemberCode: company?.xd_id ?? null,
    posterPhone: company?.phone ?? null,
  };
}

async function loadBids(companyId: string) {
  const { data: bidsData, error: bidsError } = await supabaseAdmin!
    .from('job_bids')
    .select('id, job_id, company_id, amount, bid_price_gbp, currency, message, status, viewed_at, shortlisted_at, poster_archived_at, bidder_archived_at, created_at')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (bidsError) {
    return operationalError({
      message: 'Your marketplace quotes could not be loaded. Please retry.',
      context: `marketplace.company.bids.company:${companyId}`,
      cause: bidsError,
      retryable: true,
    });
  }

  const bids = (bidsData ?? []) as unknown as BidRow[];
  const jobIds = [...new Set(bids.map((bid) => bid.job_id))];
  const jobsById = new Map<string, ReturnType<typeof bidJobProjection>>();
  if (jobIds.length > 0) {
    const { data: jobsData, error: jobsError } = await supabaseAdmin!
      .from('jobs')
      .select('id, company_id, awarded_carrier_company_id, pickup_location, pickup_postcode, pickup_country_code, pickup_datetime, pickup_time_slot, delivery_location, delivery_postcode, delivery_country_code, delivery_datetime, delivery_time_slot, vehicle_type, requested_vehicle_label, requested_cargo_label, cargo_type, pallets, weight_kg, length_cm, width_cm, height_cm, status, current_status, budget_amount, currency, service_mode, direct_delivery_required, load_details, special_requirements, exchange_posted_at, companies!jobs_company_id_fkey(name,xd_id,phone)')
      .in('id', jobIds);
    if (jobsError) {
      return operationalError({
        message: 'Your quotes loaded, but their load details are temporarily unavailable.',
        context: `marketplace.company.bid-jobs.company:${companyId}`,
        cause: jobsError,
        retryable: true,
      });
    }
    for (const raw of jobsData ?? []) {
      const row = raw as unknown as Record<string, unknown>;
      jobsById.set(String(row.id), bidJobProjection(row, companyId));
    }
  }

  return respond(200, {
    view: 'bids',
    rows: bids.map((bid) => ({ ...bid, job: jobsById.get(bid.job_id) ?? null })),
    total: bids.length,
    generatedAt: new Date().toISOString(),
  });
}

async function loadWon(companyId: string) {
  const { data, error } = await supabaseAdmin!
    .from('jobs')
    .select('id, company_id, pickup_location, pickup_postcode, delivery_location, delivery_postcode, pickup_datetime, delivery_datetime, vehicle_type, requested_vehicle_label, status, current_status, budget_amount, currency, awarded_carrier_company_id, created_at, companies!jobs_company_id_fkey(name,xd_id)')
    .eq('awarded_carrier_company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return operationalError({
      message: 'Won marketplace work could not be loaded. Please retry.',
      context: `marketplace.company.won.company:${companyId}`,
      cause: error,
      retryable: true,
    });
  }

  const rows = (data ?? []).map((raw) => {
    const row = raw as unknown as Record<string, unknown> & { companies?: CompanyRef };
    const company = companyInfo(row.companies ?? null);
    return {
      ...row,
      companies: undefined,
      posterName: company?.name ?? 'Marketplace member',
      posterMemberCode: company?.xd_id ?? null,
    };
  });

  return respond(200, { view: 'won', rows, total: rows.length, generatedAt: new Date().toISOString() });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get('companyId')?.trim() ?? '';
  if (!companyId || !z.string().uuid().safeParse(companyId).success) {
    return respond(400, { error: 'A valid company workspace is required.' });
  }

  const auth = await resolveCompanyOperator(request, companyId);
  const blocked = authResponse(auth, 'marketplace.company.get');
  if (blocked) return blocked;
  const view = searchParams.get('view')?.trim().toLowerCase() ?? 'loads';
  if (searchParams.get('register') === 'hercules' && (auth.kind !== 'ok' || !['owner','admin'].includes(auth.role) || auth.profileStatus !== 'active')) return respond(403, { error: 'Company administration permission is required.' });
  if (view === 'bids') return loadBids(companyId);
  if (view === 'won') return loadWon(companyId);
  return searchLoads(request, companyId);
}

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return operationalError({
      status: 503,
      message: 'Marketplace services are temporarily unavailable.',
      context: 'marketplace.company.post.config',
      retryable: true,
    });
  }

  const raw = await request.json().catch(() => null);
  const parsed = bidActionSchema.safeParse(raw);
  if (!parsed.success) return respond(400, { error: 'The marketplace action is incomplete or invalid.' });
  const input = parsed.data;

  const auth = await resolveCompanyOperator(request, input.companyId);
  const blocked = authResponse(auth, `marketplace.company.${input.action}`);
  if (blocked) return blocked;
  if (auth.kind !== 'ok') return respond(403, { error: 'You do not have access to this company marketplace.' });

  if (input.action === 'submit_bid') {
    let legalReadiness;
    try {
      legalReadiness = await getCommercialLegalReadiness(supabaseAdmin, input.companyId);
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'Current legal acceptance could not be verified. Please try again.',
        context: `marketplace.company.legal-readiness.company:${input.companyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!legalReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Legal agreement evidence is temporarily unavailable.' });
    }
    if (!legalReadiness.ready) {
      return respond(409, commercialLegalReadinessPayload(
        'Review and re-accept the current XDrive legal agreements before quoting for transport work.',
        legalReadiness,
        '/admin/settings/legal-agreements',
      ));
    }

    let stripeReadiness;
    try {
      stripeReadiness = await getStripeCommercialReadiness(supabaseAdmin, input.companyId);
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'Stripe commercial readiness could not be verified. Please try again.',
        context: `marketplace.company.stripe-readiness.company:${input.companyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!stripeReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Stripe commercial readiness is temporarily unavailable.' });
    }
    if (!stripeReadiness.ready) {
      return respond(409, stripeCommercialReadinessPayload(
        'Complete and activate your company Stripe account before quoting for transport work.'
      ));
    }
  }

  if (input.action === 'withdraw_bid') {
    const { data: bid, error: bidError } = await supabaseAdmin
      .from('job_bids')
      .select('id, company_id, status')
      .eq('id', input.bidId)
      .eq('company_id', input.companyId)
      .maybeSingle();
    if (bidError) {
      return operationalError({
        message: 'We could not verify this quote. Please retry.',
        context: `marketplace.company.withdraw.lookup:${input.bidId}`,
        cause: bidError,
        retryable: true,
      });
    }
    if (!bid) return respond(404, { error: 'Quote not found.' });
    if (bid.status !== 'submitted') return respond(409, { error: 'Only a submitted quote can be withdrawn.' });

    const { error: updateError } = await supabaseAdmin
      .from('job_bids')
      .update({ status: 'withdrawn' })
      .eq('id', input.bidId)
      .eq('company_id', input.companyId)
      .eq('status', 'submitted');
    if (updateError) {
      return operationalError({
        message: 'We could not withdraw this quote. Please retry.',
        context: `marketplace.company.withdraw.update:${input.bidId}`,
        cause: updateError,
        retryable: true,
      });
    }
    return respond(200, { ok: true, status: 'withdrawn' });
  }

  const { data: job, error: jobError } = await supabaseAdmin
    .from('jobs')
    .select('id, company_id, status, exchange_visibility, exchange_expires_at, direct_invite_company_id, visibility_group_id, awarded_carrier_company_id, currency')
    .eq('id', input.jobId)
    .maybeSingle();
  if (jobError) {
    return operationalError({
      message: 'We could not verify this load. Please retry.',
      context: `marketplace.company.bid.job:${input.jobId}`,
      cause: jobError,
      retryable: true,
    });
  }
  if (!job) return respond(404, { error: 'Load not found.' });
  if (job.company_id === input.companyId) return respond(403, { error: 'You cannot quote on your own company load.' });
  const blockState = await areCompaniesBlocked(supabaseAdmin, input.companyId, job.company_id);
  if (blockState.error) return respond(503, { error: 'Member block status could not be verified. Please retry.' });
  if (blockState.blocked) return respond(403, { error: 'Commercial interaction with this company is blocked.' });
  let privateGroupVisible = false;
  if (job.exchange_visibility === 'private_group' && job.visibility_group_id) {
    const { data: membership, error: membershipError } = await supabaseAdmin
      .from('network_group_members')
      .select('group_id,network_groups!inner(allow_load_visibility)')
      .eq('group_id', job.visibility_group_id)
      .eq('company_id', input.companyId)
      .eq('network_groups.allow_load_visibility', true)
      .maybeSingle();
    if (membershipError) return respond(503, { error: 'Private Group load visibility could not be verified.' });
    privateGroupVisible = Boolean(membership?.group_id);
  }
  const visible = job.exchange_visibility === 'exchange'
    || (job.exchange_visibility === 'direct' && job.direct_invite_company_id === input.companyId)
    || privateGroupVisible;
  if (!visible) return respond(404, { error: 'Load not found.' });
  if (!exchangePostActive(job.exchange_expires_at)) {
    return respond(409, { error: 'This load posting has expired and is no longer open for quotes.' });
  }
  if (!['posted', 'quoted'].includes(String(job.status ?? '').trim().toLowerCase()) || job.awarded_carrier_company_id) {
    return respond(409, { error: 'This load is no longer open for quotes.' });
  }

  const { data: existing, error: existingError } = await supabaseAdmin
    .from('job_bids')
    .select('id, status')
    .eq('job_id', input.jobId)
    .eq('company_id', input.companyId)
    .in('status', ['submitted', 'accepted'])
    .limit(1)
    .maybeSingle();
  if (existingError) {
    return operationalError({
      message: 'We could not check your existing quote. Please retry.',
      context: `marketplace.company.bid.existing:${input.jobId}`,
      cause: existingError,
      retryable: true,
    });
  }
  if (existing) return respond(409, { error: 'Your company already has an active quote on this load.' });

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('job_bids')
    .insert({
      job_id: input.jobId,
      company_id: input.companyId,
      bidder_user_id: auth.userId,
      bid_price_gbp: input.currency === 'GBP' ? input.amount : null,
      amount: input.amount,
      currency: input.currency,
      message: input.message?.trim() || null,
      status: 'submitted',
    })
    .select('id, job_id, company_id, amount, bid_price_gbp, currency, message, status, viewed_at, shortlisted_at, poster_archived_at, bidder_archived_at, created_at')
    .single();

  if (insertError) {
    return operationalError({
      message: 'We could not submit this quote. Please retry.',
      context: `marketplace.company.bid.insert:${input.jobId}`,
      cause: insertError,
      retryable: true,
    });
  }

  return respond(201, { ok: true, bid: inserted });
}

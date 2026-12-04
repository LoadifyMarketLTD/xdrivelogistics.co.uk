import { NextRequest, NextResponse } from 'next/server';

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/app/api/_lib/supabaseAdmin';
import { verifyPlatformOwner } from '@/app/api/super-admin/_lib/verifyPlatformOwner';
import { isTimestampFresh } from '@/app/api/super-admin/_lib/operationalMapTruth';
import { EXECUTING_JOB_STATUSES, isExecutingJobStatus } from '@/app/api/super-admin/_lib/jobMetricStatuses';
import { ISSUED_OUTSTANDING_INVOICE_STATUSES, OUTSTANDING_INVOICE_PAYMENT_STATUSES } from '@/app/api/super-admin/_lib/invoiceMetricStatuses';

const respond = (status: number, payload: Record<string, unknown>) => NextResponse.json(payload, { status });
const OPTIONAL_SCHEMA_CODES = new Set(['42P01', 'PGRST202', 'PGRST204', 'PGRST205', '42703']);

const isOptionalSchemaError = (error: { code?: string } | null | undefined) => Boolean(error?.code && OPTIONAL_SCHEMA_CODES.has(error.code));
const today = () => new Date().toISOString().slice(0, 10);

type Result<T> = { data: T; available: boolean; note?: string };
type AnyRow = Record<string, unknown>;

async function optionalRows<T>(promise: PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>, label: string): Promise<Result<T[]>> {
  const result = await promise;
  if (!result.error) return { data: result.data ?? [], available: true };
  if (isOptionalSchemaError(result.error)) return { data: [], available: false, note: `${label} schema is not available in this environment.` };
  throw new Error(`${label}: ${result.error.message}`);
}

async function optionalCount(table: string, column: string, id: string): Promise<number | null> {
  if (!supabaseAdmin) return null;
  const result = await supabaseAdmin.from(table).select('id', { count: 'exact', head: true }).eq(column, id);
  if (result.error) return null;
  return result.count ?? 0;
}

const dedupeById = <T extends AnyRow>(rows: T[]) => {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const id = typeof row.id === 'string' ? row.id : JSON.stringify(row);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export async function GET(request: NextRequest, context: { params: Promise<{ entityId: string }> }) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return respond(503, { error: 'Server auth is not configured.' });
  const owner = await verifyPlatformOwner(request);
  if (!owner) return respond(403, { error: 'Forbidden: active Platform Owner required.' });

  const { entityId: rawId } = await context.params;
  const entityId = rawId.trim();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(entityId)) {
    return respond(400, { error: 'Invalid company identifier.' });
  }

  const companyResult = await supabaseAdmin
    .from('companies')
    .select('id, name, legal_name, trading_name, status, company_type, company_number, vat_number, email, phone, contact_name, website, address_line1, address_line2, city, postcode, country, description, xd_id, international_work_approved, created_by, review_notes, reviewed_by, reviewed_at, created_at, updated_at')
    .eq('id', entityId)
    .maybeSingle();
  if (companyResult.error) return respond(500, { error: companyResult.error.message });
  if (!companyResult.data) return respond(404, { error: 'Company not found.' });
  const company = companyResult.data;

  const [
    members, drivers, vehicles, postedJobs, awardedJobs, invoices, quotes, bids,
    tickets, invoiceDisputes, audit, cases, onboarding, companyDocs, reviews, fraudCases,
  ] = await Promise.all([
    optionalRows(supabaseAdmin.from('company_memberships').select('user_id, invited_email, role_in_company, status, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Company memberships'),
    optionalRows(supabaseAdmin.from('drivers').select('id, user_id, display_name, full_name, name, email, phone, status, is_active, availability_status, app_access, driver_type, reg_number, vehicle_type, can_commercial_bid, international_work_approved, last_app_login, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Drivers'),
    optionalRows(supabaseAdmin.from('vehicles').select('id, assigned_driver_id, reg, registration, reg_plate, make, model, vehicle_type, status, current_status, is_available, is_tracked, current_location, last_tracked_at, international_work_approved, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Vehicles'),
    optionalRows(supabaseAdmin.from('jobs').select('id, load_ref, load_id, title, status, current_status, pickup_location, pickup_postcode, delivery_location, delivery_postcode, pickup_lat, pickup_lng, delivery_lat, delivery_lng, assigned_driver_id, vehicle_id, agreed_rate_gbp, currency, exchange_visibility, created_at, completed_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Posted jobs'),
    optionalRows(supabaseAdmin.from('jobs').select('id, load_ref, load_id, title, status, current_status, pickup_location, pickup_postcode, delivery_location, delivery_postcode, pickup_lat, pickup_lng, delivery_lat, delivery_lng, assigned_driver_id, vehicle_id, agreed_rate_gbp, currency, exchange_visibility, created_at, completed_at').eq('awarded_carrier_company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Awarded jobs'),
    optionalRows(supabaseAdmin.from('invoices').select('id, company_id, buyer_company_id, supplier_company_id, invoice_number, job_id, status, payment_status, amount, total, currency, due_date, paid_at, created_at, updated_at').or(`company_id.eq.${entityId},buyer_company_id.eq.${entityId},supplier_company_id.eq.${entityId}`).order('created_at', { ascending: false }).limit(250), 'Invoices'),
    optionalRows(supabaseAdmin.from('quotes').select('id, status, amount, currency, customer_name, pickup_location, delivery_location, quote_sent_at, accepted_at, converted_at, converted_job_id, execution_mode, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Quotes'),
    optionalRows(supabaseAdmin.from('job_bids').select('id, job_id, bidder_driver_id, quote_vehicle_id, status, amount, amount_gbp, bid_price_gbp, currency, created_at, updated_at').eq('bidder_company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Marketplace bids'),
    optionalRows(supabaseAdmin.from('support_tickets').select('id, subject, description, category, priority, status, assigned_to_user_id, resolution_note, resolved_at, closed_at, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Support tickets'),
    optionalRows(supabaseAdmin.from('invoice_disputes').select('id, invoice_id, company_id, buyer_company_id, supplier_company_id, job_id, reason, details, status, resolution_note, created_at, resolved_at').or(`company_id.eq.${entityId},buyer_company_id.eq.${entityId},supplier_company_id.eq.${entityId}`).order('created_at', { ascending: false }).limit(250), 'Invoice disputes'),
    optionalRows(supabaseAdmin.from('owner_audit_log').select('id, actor_user_id, target_type, target_id, target_name, target_company_id, action_type, old_status, new_status, reason, metadata, created_at').eq('target_company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Owner audit'),
    optionalRows(supabaseAdmin.from('platform_cases').select('id, reference, source, case_type, severity, status, title, description, entity_type, entity_id, assigned_to_user_id, created_at, updated_at').eq('company_id', entityId).order('updated_at', { ascending: false }).limit(250), 'Platform cases'),
    optionalRows(supabaseAdmin.from('onboarding_applications').select('id, user_id, email, account_type, workspace_mode, owner_driver_workspace, status, current_step, completion_percentage, risk_status, risk_reason, review_notes, reviewed_by, reviewed_at, company_id, created_at, updated_at, submitted_at, last_activity_at').eq('company_id', entityId).order('last_activity_at', { ascending: false }).limit(50), 'Onboarding applications'),
    optionalRows(supabaseAdmin.from('company_documents').select('id, company_id, onboarding_application_id, doc_type, status, issued_date, expiry_date, reviewed_by, reviewed_at, review_notes, risk_status, risk_reasons, created_at, updated_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Company documents'),
    optionalRows(supabaseAdmin.from('reviews').select('id, company_id, job_id, reviewer_user_id, reviewed_user_id, rating, comment, created_at').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Review evidence'),
    optionalRows(supabaseAdmin.from('fraud_review_cases').select('id, subject_user_id, subject_company_id, onboarding_application_id, matched_user_id, matched_company_id, case_type, severity, status, automatic_hold, evidence, decision_reason, assigned_to, decided_by, decided_at, created_at, updated_at').or(`subject_company_id.eq.${entityId},matched_company_id.eq.${entityId}`).order('created_at', { ascending: false }).limit(250), 'Fraud review cases'),
  ]);

  const memberUserIds = members.data.map((row) => String((row as AnyRow).user_id ?? '')).filter(Boolean);
  const governanceUserIds = [company.created_by, company.reviewed_by].map((id) => String(id ?? '')).filter(Boolean);
  const profileUserIds = Array.from(new Set([...memberUserIds, ...governanceUserIds]));
  const profiles = profileUserIds.length
    ? await optionalRows(supabaseAdmin.from('profiles').select('user_id, full_name, role, status, phone, xd_id, company_id, created_at, updated_at').in('user_id', profileUserIds), 'Member and governance profiles')
    : { data: [], available: true } as Result<AnyRow[]>;
  const profileById = new Map(profiles.data.map((row) => [String((row as AnyRow).user_id), row as AnyRow]));

  const creatorProfile = company.created_by ? profileById.get(String(company.created_by)) ?? null : null;
  const creatorProfileCompanyId = creatorProfile && typeof creatorProfile.company_id === 'string' ? creatorProfile.company_id : null;
  const activeCurrentMemberships = members.data.filter((row) => String((row as AnyRow).status ?? '').toLowerCase() === 'active');
  const activeCurrentProfiles = memberUserIds
    .map((id) => profileById.get(id))
    .filter((profile): profile is AnyRow => Boolean(profile))
    .filter((profile) => String(profile.status ?? '').toLowerCase() === 'active' && String(profile.company_id ?? '') === entityId);

  let canonicalCompany: AnyRow | null = null;
  let canonicalMembership: AnyRow | null = null;
  if (creatorProfileCompanyId && creatorProfileCompanyId !== entityId) {
    const [canonicalCompanyResult, canonicalMembershipResult] = await Promise.all([
      supabaseAdmin.from('companies').select('id, name, legal_name, trading_name, email, status, company_type, xd_id').eq('id', creatorProfileCompanyId).maybeSingle(),
      company.created_by
        ? supabaseAdmin.from('company_memberships').select('company_id, user_id, role_in_company, status').eq('company_id', creatorProfileCompanyId).eq('user_id', company.created_by).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (canonicalCompanyResult.error) throw new Error(`Canonical company resolution: ${canonicalCompanyResult.error.message}`);
    if (canonicalMembershipResult.error) throw new Error(`Canonical membership resolution: ${canonicalMembershipResult.error.message}`);
    canonicalCompany = canonicalCompanyResult.data as AnyRow | null;
    canonicalMembership = canonicalMembershipResult.data as AnyRow | null;
  }

  const creatorAuth = company.created_by ? await supabaseAdmin.auth.admin.getUserById(String(company.created_by)) : { data: { user: null }, error: null };
  const creatorAuthEmail = creatorAuth.error ? null : creatorAuth.data.user?.email ?? null;
  const canonicalMembershipActive = String(canonicalMembership?.status ?? '').toLowerCase() === 'active';
  const canonicalCompanyActive = String(canonicalCompany?.status ?? '').toLowerCase() === 'active';
  const legacyOrphaned = Boolean(
    creatorProfileCompanyId
    && creatorProfileCompanyId !== entityId
    && activeCurrentMemberships.length === 0
    && activeCurrentProfiles.length === 0
    && canonicalCompany
    && canonicalCompanyActive
    && canonicalMembershipActive
  );
  const identityResolution = {
    recordState: legacyOrphaned ? 'legacy_orphaned' : 'canonical_or_current',
    rawCompanyStatus: company.status,
    activeMembershipCount: activeCurrentMemberships.length,
    activeProfileCount: activeCurrentProfiles.length,
    creatorUserId: company.created_by ?? null,
    creatorAuthEmail,
    creatorProfileCompanyId,
    canonicalCompany,
    canonicalMembership,
    reason: legacyOrphaned
      ? 'This company record has no active membership/profile authority, while its creator currently has an active owner membership on another active company.'
      : null,
  };

  const driverIds = drivers.data.map((row) => String((row as AnyRow).id ?? '')).filter(Boolean);
  const vehicleIds = vehicles.data.map((row) => String((row as AnyRow).id ?? '')).filter(Boolean);
  const invoiceIds = invoices.data.map((row) => String((row as AnyRow).id ?? '')).filter(Boolean);
  const onboardingIds = onboarding.data.map((row) => String((row as AnyRow).id ?? '')).filter(Boolean);
  const relatedJobIds = Array.from(new Set([...postedJobs.data, ...awardedJobs.data].map((row) => String((row as AnyRow).id ?? '')).filter(Boolean)));

  const [driverDocs, vehicleDocs, payments, companyNotifications, onboardingNotifications, raisedJobDisputes, relatedJobDisputes, driverLocations, availabilityPresence] = await Promise.all([
    driverIds.length ? optionalRows(supabaseAdmin.from('driver_documents').select('id, driver_id, doc_type, status, expiry_date, issued_date, rejection_reason, verified_by, verified_at, risk_status, risk_reasons, created_at').in('driver_id', driverIds).order('created_at', { ascending: false }).limit(500), 'Driver documents') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    vehicleIds.length ? optionalRows(supabaseAdmin.from('vehicle_documents').select('id, vehicle_id, doc_type, status, expiry_date, issued_date, rejection_reason, verified_by, verified_at, risk_status, risk_reasons, created_at').in('vehicle_id', vehicleIds).order('created_at', { ascending: false }).limit(500), 'Vehicle documents') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    invoiceIds.length ? optionalRows(supabaseAdmin.from('invoice_payment_history').select('id, invoice_id, company_id, amount, currency, settlement_method, external_reference, note, status_after, paid_at, created_at').in('invoice_id', invoiceIds).order('created_at', { ascending: false }).limit(500), 'Payment history') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    optionalRows(supabaseAdmin.from('notification_events').select('id, event_type, entity_type, entity_id, company_id, recipient_user_id, status, created_at, processed_at, attempt_count, last_error').eq('company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Company-bound notifications'),
    onboardingIds.length ? optionalRows(supabaseAdmin.from('notification_events').select('id, event_type, entity_type, entity_id, company_id, recipient_user_id, status, created_at, processed_at, attempt_count, last_error').eq('entity_type', 'onboarding_application').in('entity_id', onboardingIds).order('created_at', { ascending: false }).limit(250), 'Onboarding notifications') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    optionalRows(supabaseAdmin.from('job_disputes').select('id, job_id, raised_by_company_id, status, description, resolution_note, resolved_by, resolved_at, created_at, updated_at').eq('raised_by_company_id', entityId).order('created_at', { ascending: false }).limit(250), 'Raised job disputes'),
    relatedJobIds.length ? optionalRows(supabaseAdmin.from('job_disputes').select('id, job_id, raised_by_company_id, status, description, resolution_note, resolved_by, resolved_at, created_at, updated_at').in('job_id', relatedJobIds).order('created_at', { ascending: false }).limit(250), 'Related job disputes') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    driverIds.length ? optionalRows(supabaseAdmin.from('driver_locations').select('id, driver_id, vehicle_id, job_id, lat, lng, speed_mph, heading, recorded_at, source, source_provider').in('driver_id', driverIds).order('recorded_at', { ascending: false }).limit(1000), 'Driver locations') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
    driverIds.length ? optionalRows(supabaseAdmin.from('driver_availability_presence').select('driver_id, exact_lat, exact_lng, visibility, available_until, recorded_at, updated_at').in('driver_id', driverIds).order('recorded_at', { ascending: false }).limit(1000), 'Driver availability presence') : Promise.resolve({ data: [], available: true } as Result<AnyRow[]>),
  ]);

  const latestOnboarding = onboarding.data[0] as AnyRow | undefined;
  let missingDocuments: string[] = [];
  let missingDocumentsAvailable = true;
  let missingDocumentsNote: string | null = null;
  if (latestOnboarding?.id) {
    const missing = await supabaseAdmin.rpc('get_missing_onboarding_documents', { p_application_id: latestOnboarding.id });
    if (missing.error) {
      missingDocumentsAvailable = false;
      missingDocumentsNote = 'Canonical onboarding missing-document preflight is unavailable.';
    } else {
      missingDocuments = (missing.data ?? []).map((row: AnyRow) => String(row.doc_type ?? row.required_doc_type ?? row.document_type ?? 'required_document'));
    }
  }

  const allDocs = [...companyDocs.data, ...driverDocs.data, ...vehicleDocs.data] as AnyRow[];
  const todayValue = today();
  const expiredDocs = allDocs.filter((row) => typeof row.expiry_date === 'string' && row.expiry_date < todayValue);
  const pendingDocs = allDocs.filter((row) => String(row.status ?? '').toLowerCase() === 'pending');
  const rejectedDocs = allDocs.filter((row) => String(row.status ?? '').toLowerCase() === 'rejected');
  const riskDocs = allDocs.filter((row) => !['', 'clear', 'none', 'ok'].includes(String(row.risk_status ?? '').toLowerCase()));
  const openTickets = tickets.data.filter((row) => !['resolved', 'closed'].includes(String((row as AnyRow).status ?? '').toLowerCase()));
  const openCases = cases.data.filter((row) => !['resolved', 'closed'].includes(String((row as AnyRow).status ?? '').toLowerCase()));
  const openFraudCases = fraudCases.data.filter((row) => !['cleared', 'dismissed', 'closed', 'resolved'].includes(String((row as AnyRow).status ?? '').toLowerCase()));
  const unpaidInvoices = invoices.data.filter((row) => !['paid', 'settled'].includes(String((row as AnyRow).payment_status ?? '').toLowerCase()));
  const activeJobs = dedupeById([...postedJobs.data, ...awardedJobs.data] as AnyRow[]).filter((row) => isExecutingJobStatus(row.status));
  const notifications = dedupeById([...companyNotifications.data, ...onboardingNotifications.data] as AnyRow[]);
  const failedNotifications = notifications.filter((row) => String(row.status ?? '').toLowerCase() === 'failed');
  const jobDisputes = dedupeById([...raisedJobDisputes.data, ...relatedJobDisputes.data] as AnyRow[]);
  const openJobDisputes = jobDisputes.filter((row) => !['resolved', 'closed'].includes(String(row.status ?? '').toLowerCase()));
  const openInvoiceDisputes = invoiceDisputes.data.filter((row) => !['resolved', 'closed'].includes(String((row as AnyRow).status ?? '').toLowerCase()));
  const lowReviews = reviews.data.filter((row) => Number((row as AnyRow).rating ?? 5) <= 2);

  const activeCountResult = await supabaseAdmin.from('jobs').select('id', { count: 'exact', head: true })
    .or(`company_id.eq.${entityId},awarded_carrier_company_id.eq.${entityId}`).in('status', EXECUTING_JOB_STATUSES);
  const activeJobCount = !activeCountResult.error && typeof activeCountResult.count === 'number' ? activeCountResult.count : null;
  const issuedOutstandingResult = await supabaseAdmin.from('invoices').select('id', { count: 'exact', head: true })
    .or(`company_id.eq.${entityId},buyer_company_id.eq.${entityId},supplier_company_id.eq.${entityId}`)
    .in('status', ISSUED_OUTSTANDING_INVOICE_STATUSES).in('payment_status', OUTSTANDING_INVOICE_PAYMENT_STATUSES);
  const issuedOutstandingCount = !issuedOutstandingResult.error && typeof issuedOutstandingResult.count === 'number' ? issuedOutstandingResult.count : null;
  const counts = await Promise.all([
    optionalCount('company_memberships', 'company_id', entityId),
    optionalCount('drivers', 'company_id', entityId),
    optionalCount('vehicles', 'company_id', entityId),
    optionalCount('jobs', 'company_id', entityId),
    optionalCount('jobs', 'awarded_carrier_company_id', entityId),
    optionalCount('support_tickets', 'company_id', entityId),
    optionalCount('company_documents', 'company_id', entityId),
  ]);

  const coverageCandidates = [
    { domain: 'people.memberships', returned: members.data.length, limit: 250, exactTotal: counts[0] },
    { domain: 'fleet.drivers', returned: drivers.data.length, limit: 250, exactTotal: counts[1] },
    { domain: 'fleet.vehicles', returned: vehicles.data.length, limit: 250, exactTotal: counts[2] },
    { domain: 'operations.postedJobs', returned: postedJobs.data.length, limit: 250, exactTotal: counts[3] },
    { domain: 'operations.awardedJobs', returned: awardedJobs.data.length, limit: 250, exactTotal: counts[4] },
    { domain: 'finance.invoices', returned: invoices.data.length, limit: 250, exactTotal: null },
    { domain: 'marketplace.quotes', returned: quotes.data.length, limit: 250, exactTotal: null },
    { domain: 'marketplace.bids', returned: bids.data.length, limit: 250, exactTotal: null },
    { domain: 'support.tickets', returned: tickets.data.length, limit: 250, exactTotal: counts[5] },
    { domain: 'support.invoiceDisputes', returned: invoiceDisputes.data.length, limit: 250, exactTotal: null },
    { domain: 'audit.rows', returned: audit.data.length, limit: 250, exactTotal: null },
    { domain: 'support.cases', returned: cases.data.length, limit: 250, exactTotal: null },
    { domain: 'onboarding.applications', returned: onboarding.data.length, limit: 50, exactTotal: null },
    { domain: 'compliance.companyDocuments', returned: companyDocs.data.length, limit: 250, exactTotal: counts[6] },
    { domain: 'support.complaints', returned: reviews.data.length, limit: 250, exactTotal: null },
    { domain: 'compliance.fraudCases', returned: fraudCases.data.length, limit: 250, exactTotal: null },
    { domain: 'compliance.driverDocuments', returned: driverDocs.data.length, limit: 500, exactTotal: null },
    { domain: 'compliance.vehicleDocuments', returned: vehicleDocs.data.length, limit: 500, exactTotal: null },
    { domain: 'finance.payments', returned: payments.data.length, limit: 500, exactTotal: null },
    { domain: 'notifications.company', returned: companyNotifications.data.length, limit: 250, exactTotal: null },
    { domain: 'notifications.onboarding', returned: onboardingNotifications.data.length, limit: 250, exactTotal: null },
    { domain: 'support.raisedJobDisputes', returned: raisedJobDisputes.data.length, limit: 250, exactTotal: null },
    { domain: 'support.relatedJobDisputes', returned: relatedJobDisputes.data.length, limit: 250, exactTotal: null },
    { domain: 'live.driverLocations', returned: driverLocations.data.length, limit: 1000, exactTotal: null },
    { domain: 'live.availabilityPresence', returned: availabilityPresence.data.length, limit: 1000, exactTotal: null },
  ];
  const unavailableEvidenceCount = [
    members, drivers, vehicles, postedJobs, awardedJobs, invoices, quotes, bids, tickets,
    invoiceDisputes, audit, cases, onboarding, companyDocs, reviews, fraudCases, profiles,
    driverDocs, vehicleDocs, payments, companyNotifications, onboardingNotifications,
    raisedJobDisputes, relatedJobDisputes, driverLocations, availabilityPresence,
  ].filter((source) => !source.available).length + (missingDocumentsAvailable ? 0 : 1) + (activeJobCount === null ? 1 : 0) + (issuedOutstandingCount === null ? 1 : 0);
  const limitedDomains = coverageCandidates.filter((entry) =>
    entry.exactTotal !== null ? entry.exactTotal > entry.returned : entry.returned >= entry.limit,
  );

  const latestLocationByDriver = new Map<string, AnyRow>();
  for (const row of driverLocations.data as AnyRow[]) {
    const driverId = String(row.driver_id ?? '');
    if (driverId && !latestLocationByDriver.has(driverId)) latestLocationByDriver.set(driverId, row);
  }
  const availabilityByDriver = new Map<string, AnyRow>();
  for (const row of availabilityPresence.data as AnyRow[]) {
    const driverId = String(row.driver_id ?? '');
    if (driverId && !availabilityByDriver.has(driverId)) availabilityByDriver.set(driverId, row);
  }
  const vehicleByDriver = new Map<string, AnyRow>();
  for (const row of vehicles.data as AnyRow[]) {
    const driverId = String(row.assigned_driver_id ?? '');
    if (driverId && !vehicleByDriver.has(driverId)) vehicleByDriver.set(driverId, row);
  }

  const nowMs = Date.now();
  const liveDrivers = (drivers.data as AnyRow[]).map((driver) => {
    const id = String(driver.id ?? '');
    const location = latestLocationByDriver.get(id) ?? null;
    const presence = availabilityByDriver.get(id) ?? null;
    const locationAt = location?.recorded_at ? Date.parse(String(location.recorded_at)) : Number.NaN;
    const presenceAt = presence?.recorded_at
      ? Date.parse(String(presence.recorded_at))
      : presence?.updated_at
        ? Date.parse(String(presence.updated_at))
        : Number.NaN;
    const presenceFresh = isTimestampFresh(presenceAt, nowMs);
    const presenceActive = presence?.exact_lat != null
      && presence?.exact_lng != null
      && (!presence.available_until || Date.parse(String(presence.available_until)) > nowMs)
      && presenceFresh;
    const usePresence = presenceActive && (!Number.isFinite(locationAt) || (Number.isFinite(presenceAt) && presenceAt >= locationAt));
    const lat = usePresence ? presence?.exact_lat ?? null : location?.lat ?? null;
    const lng = usePresence ? presence?.exact_lng ?? null : location?.lng ?? null;
    const recordedAt = usePresence ? presence?.recorded_at ?? presence?.updated_at ?? null : location?.recorded_at ?? null;
    const recordedTimestamp = recordedAt ? Date.parse(String(recordedAt)) : Number.NaN;
    const fresh = isTimestampFresh(recordedTimestamp, nowMs);
    const availability = String(driver.availability_status ?? '').toLowerCase();
    const status: 'online' | 'busy' | 'offline' | 'sold' =
      String(driver.status ?? '').toLowerCase() === 'inactive'
        || driver.is_active === false || availability === 'offline' || (!fresh && !presenceActive)
        ? 'offline'
        : availability === 'busy'
          ? 'busy'
          : 'online';
    const vehicle = vehicleByDriver.get(id) ?? null;
    const registration = vehicle ? String(vehicle.registration ?? vehicle.reg_plate ?? vehicle.reg ?? '—') : null;
    const vehicleLabel = vehicle
      ? [vehicle.make, vehicle.model].filter(Boolean).join(' ') || String(vehicle.vehicle_type ?? 'Vehicle')
      : null;
    return {
      id,
      name: String(driver.display_name ?? driver.full_name ?? driver.name ?? 'Driver'),
      status,
      vehicle: vehicle ? { registration, label: vehicleLabel } : null,
      location: lat != null && lng != null ? {
        lat: Number(lat),
        lng: Number(lng),
        heading: usePresence || location?.heading == null ? null : Number(location.heading),
        speed_mph: usePresence || location?.speed_mph == null ? null : Number(location.speed_mph),
        recorded_at: recordedAt == null ? null : String(recordedAt),
        source: usePresence ? 'availability_presence' : location?.source == null ? null : String(location.source),
      } : null,
    };
  });

  const mapJobs = activeJobs.map((job) => ({
    id: String(job.id ?? ''),
    short_id: String(job.load_ref ?? job.load_id ?? job.id ?? '').slice(0, 12),
    client: String(company.trading_name ?? company.name ?? company.legal_name ?? 'Company job'),
    status: String(job.current_status ?? job.status ?? 'unknown'),
    pickup: String(job.pickup_location ?? job.pickup_postcode ?? 'Pickup'),
    delivery: String(job.delivery_location ?? job.delivery_postcode ?? 'Delivery'),
    eta: null,
    map: {
      pickup_lat: job.pickup_lat == null ? null : Number(job.pickup_lat),
      pickup_lng: job.pickup_lng == null ? null : Number(job.pickup_lng),
      delivery_lat: job.delivery_lat == null ? null : Number(job.delivery_lat),
      delivery_lng: job.delivery_lng == null ? null : Number(job.delivery_lng),
    },
  }));

  return respond(200, {
    coverage: {
      complete: limitedDomains.length === 0 && unavailableEvidenceCount === 0,
      unavailableEvidenceCount,
      limitedDomains,
      note: limitedDomains.length
        ? 'Company 360 contains capped recent snapshots for the listed domains. Exact total counters are used where available; derived issue/open metrics can be lower bounds when a snapshot is capped.'
        : unavailableEvidenceCount ? 'Some Company 360 sources are unavailable, so coverage cannot be confirmed.'
        : 'No Company 360 snapshot cap or unavailable source was detected.',
    },
    company: {
      ...company,
      created_by_profile: company.created_by ? profileById.get(String(company.created_by)) ?? null : null,
      reviewed_by_profile: company.reviewed_by ? profileById.get(String(company.reviewed_by)) ?? null : null,
    },
    liveMap: {
      drivers: liveDrivers,
      jobs: mapJobs,
      routes: mapJobs.filter((job) =>
        job.map.pickup_lat !== null
        && job.map.pickup_lng !== null
        && job.map.delivery_lat !== null
        && job.map.delivery_lng !== null,
      ),
      note: 'Platform Owner fleet map uses the newest execution-tracking or active availability-presence position for each company driver. Fresh locations are live; stale last-known locations remain visible only as offline context.',
    },
    identityResolution,
    summary: {
      onboardingStatus: latestOnboarding?.status ?? null,
      onboardingStep: latestOnboarding?.current_step ?? null,
      onboardingCompletion: Number(latestOnboarding?.completion_percentage ?? 0),
      onboardingRisk: latestOnboarding?.risk_status ?? null,
      missingOnboardingDocuments: missingDocuments.length,
      companyDocuments: counts[6] ?? companyDocs.data.length,
      documentIssues: pendingDocs.length + rejectedDocs.length + expiredDocs.length + riskDocs.length,
      expiredDocuments: expiredDocs.length,
      pendingDocuments: pendingDocs.length,
      rejectedDocuments: rejectedDocs.length,
      riskyDocuments: riskDocs.length,
      members: counts[0] ?? members.data.length,
      drivers: counts[1] ?? drivers.data.length,
      vehicles: counts[2] ?? vehicles.data.length,
      postedJobs: counts[3] ?? postedJobs.data.length,
      awardedJobs: counts[4] ?? awardedJobs.data.length,
      activeJobs: activeJobCount,
      invoices: invoices.data.length,
      unpaidInvoices: unpaidInvoices.length,
      outstandingInvoices: issuedOutstandingCount,
      supportTickets: counts[5] ?? tickets.data.length,
      openTickets: openTickets.length,
      openCases: openCases.length,
      openFraudCases: openFraudCases.length,
      openJobDisputes: openJobDisputes.length,
      openInvoiceDisputes: openInvoiceDisputes.length,
      lowRatedReviews: lowReviews.length,
      failedNotifications: failedNotifications.length,
      auditEvents: audit.data.length,
    },
    onboarding: {
      available: onboarding.available,
      latest: latestOnboarding ?? null,
      applications: onboarding.data,
      missingDocuments,
      missingDocumentsAvailable,
      note: missingDocumentsNote ?? onboarding.note ?? null,
    },
    people: {
      available: members.available && profiles.available,
      memberships: members.data.map((membership) => {
        const userId = String((membership as AnyRow).user_id ?? '');
        return { ...membership, profile: userId ? profileById.get(userId) ?? null : null };
      }),
      governanceProfiles: {
        createdBy: company.created_by ? profileById.get(String(company.created_by)) ?? null : null,
        reviewedBy: company.reviewed_by ? profileById.get(String(company.reviewed_by)) ?? null : null,
      },
      note: members.note ?? profiles.note ?? null,
    },
    fleet: { available: drivers.available && vehicles.available, drivers: drivers.data, vehicles: vehicles.data, note: drivers.note ?? vehicles.note ?? null },
    compliance: {
      available: companyDocs.available && driverDocs.available && vehicleDocs.available && fraudCases.available,
      companyDocuments: companyDocs.data,
      driverDocuments: driverDocs.data,
      vehicleDocuments: vehicleDocs.data,
      fraudCases: fraudCases.data,
      missingOnboardingDocuments: missingDocuments,
      note: companyDocs.note ?? driverDocs.note ?? vehicleDocs.note ?? fraudCases.note ?? missingDocumentsNote,
    },
    operations: { postedJobs: postedJobs.data, awardedJobs: awardedJobs.data, jobDisputes },
    marketplace: { quotes: quotes.data, bids: bids.data, disputes: jobDisputes },
    finance: { invoices: invoices.data, payments: payments.data, disputes: invoiceDisputes.data, note: invoices.note ?? payments.note ?? invoiceDisputes.note ?? null },
    support: {
      tickets: tickets.data,
      reviewEvidence: reviews.data,
      complaints: reviews.data, // Compatibility alias; review evidence is not a formal complaint register.
      ticketsAvailable: tickets.available,
      reviewsAvailable: reviews.available,
      jobDisputesAvailable: raisedJobDisputes.available && relatedJobDisputes.available,
      invoiceDisputesAvailable: invoiceDisputes.available,
      fraudCasesAvailable: fraudCases.available,
      invoiceDisputes: invoiceDisputes.data,
      jobDisputes,
      cases: cases.data,
      fraudCases: fraudCases.data,
      casesAvailable: cases.available,
      note: tickets.note ?? reviews.note ?? invoiceDisputes.note ?? raisedJobDisputes.note ?? relatedJobDisputes.note ?? cases.note ?? fraudCases.note ?? null,
    },
    notifications: { rows: notifications, note: companyNotifications.note ?? onboardingNotifications.note ?? null },
    audit: { rows: audit.data, available: audit.available, note: audit.note ?? null },
  });
}

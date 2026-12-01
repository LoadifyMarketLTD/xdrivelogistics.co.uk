import { NextRequest, NextResponse } from 'next/server';
import { isValidTargetPriceGbp } from '../../../../lib/smartReadLoad';
import { z } from 'zod';
import { labelToCargoType, labelToVehicleType } from '../../../../lib/vehicleTypes';
import { POST_LOAD_FREIGHT, normalizeFreightRequirements, freightHandlingFlags } from '../../../../lib/postLoadCatalog';
import { buildStopContacts, stopContactFields } from '../../../../lib/postLoadStopContacts';
import {
  getBearerToken,
  isSupabaseAdminConfigured,
  supabaseAdmin,
  supabaseValidator,
} from '../../_lib/supabaseAdmin';
import { getFeatureFlags, getGlobalSettingBoolean } from '../../_lib/platformFlags';
import { operationalError } from '../../_lib/operationalError';
import { calculateJobRouteMetrics } from '../../_lib/jobRouteMetrics';
import { publicTown } from '../../driver/_lib/mobilePublicArea';
import { areCompaniesBlocked } from '../../_lib/companyBlocks';
import { getStripeCommercialReadiness, stripeCommercialReadinessPayload } from '../../_lib/stripeCommercialReadiness';
import { getCommercialLegalReadiness, commercialLegalReadinessPayload } from '../../_lib/commercialLegalReadiness';
import { getTransportBuyerRiskSnapshot, logTransportBuyerRiskBlockedEvent, transportBuyerRiskBlockedPayload } from '../../_lib/transportBuyerRisk';

const optionalText = z.string().trim().max(2000).optional().nullable();
const optionalNumber = z.number().finite().nonnegative().optional().nullable();
const additionalStopSchema = z.object({
  type: z.enum(['collection', 'delivery']),
  address: z.string().trim().min(3).max(1000),
  postcode: z.string().trim().min(2).max(20),
  contact: optionalText,
  phone: optionalText,
  ...stopContactFields,
  dateTime: z.string().trim().optional().nullable(),
  timeMode: z.enum(["ASAP","On Time","At","Before","By","Between"]).optional(),
  endDateTime: z.string().trim().optional().nullable(),
  instructions: optionalText,
});

const bodySchema = z.object({
  idempotencyKey: z.string().uuid(),
  requireIdempotency: z.boolean().optional().default(false),
  companyId: z.string().uuid(),
  mode: z.enum(['broker', 'customer', 'admin']),
  jobStatus: z.enum(['draft', 'posted']).optional(),
  visibility: z.enum(['private', 'exchange', 'private_group']).optional(),
  visibilityGroupId: z.string().uuid().optional().nullable(),
  serviceMode: z.enum(['asap_direct', 'timed_direct', 'coload_permitted', 'flexible', 'multi_drop']).optional().nullable(),
  loadType: z.enum(['on_demand', 'regular_load', 'daily_hire']).optional().default('on_demand'),
  regularSchedule: z.object({
    days: z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).min(1).max(7),
    endDate: z.string().trim().optional().nullable(),
  }).optional().nullable(),
  hireEndDateTime: z.string().trim().optional().nullable(),
  publish: z.boolean(),
  proximityAlertsEnabled: z.boolean().optional().default(false),
  pickupAlertRadiusMiles: z.union([z.literal(1), z.literal(2), z.literal(5), z.literal(10)]).optional().default(1),
  deliveryAlertRadiusMiles: z.union([z.literal(1), z.literal(2), z.literal(5), z.literal(10)]).optional().default(1),
  directInviteCompanyId: z.string().uuid().optional().nullable(),
  directBookingTarget: z.discriminatedUnion('type', [
    z.object({ type: z.literal('exchange_member'), companyId: z.string().uuid() }),
    z.object({
      type: z.literal('external_subcontractor'),
      contactName: z.string().trim().min(2).max(160),
      companyName: z.string().trim().max(200).optional().nullable(),
      email: z.string().trim().email().optional().nullable().or(z.literal('')),
      phone: z.string().trim().min(5).max(60),
      agreedRate: optionalNumber,
      paymentTerms: z.enum(['Pay now', '7 days', '14 days', '30 days']).optional().nullable(),
    }),
    z.object({
      type: z.literal('internal_resource'),
      driverId: z.string().uuid(),
      vehicleId: z.string().uuid(),
    }),
  ]).optional().nullable(),
  clientName: optionalText,
  clientEmail: z.string().trim().email().optional().nullable().or(z.literal('')),
  clientPhone: optionalText,
  pickupDateTime: z.string().trim().min(1),
  pickupTimeSlot: z.string().trim().max(50),
  pickupTown: z.string().trim().max(80).optional().nullable(),
  pickupAddress: z.string().trim().min(3).max(1000),
  pickupPostcode: z.string().trim().min(2).max(20),
  collectionContact: optionalText,
  collectionPhone: optionalText,
  collectionCompany: stopContactFields.company,
  collectionEmail: stopContactFields.email,
  collectionContactNotes: stopContactFields.contactNotes,
  deliveryDateTime: z.string().trim().optional().nullable(),
  deliveryTimeSlot: z.string().trim().max(50),
  deliveryTown: z.string().trim().max(80).optional().nullable(),
  deliveryAddress: z.string().trim().min(3).max(1000),
  deliveryPostcode: z.string().trim().min(2).max(20),
  deliveryContact: optionalText,
  deliveryPhone: optionalText,
  deliveryCompany: stopContactFields.company,
  deliveryEmail: stopContactFields.email,
  deliveryContactNotes: stopContactFields.contactNotes,
  additionalStops: z.array(additionalStopSchema).max(8).optional().default([]),
  vehicleLabel: z.string().trim().min(1).max(100),
  cargoLabel: z.string().trim().min(1).max(100),
  weightKg: optionalNumber,
  pallets: z.number().int().nonnegative().optional().nullable(),
  itemCount: z.number().int().nonnegative().optional().nullable(),
  lengthCm: optionalNumber,
  widthCm: optionalNumber,
  heightCm: optionalNumber,
  cargoValueGbp: optionalNumber,
  customerReference: optionalText,
  purchaseOrder: optionalText,
  bookingReference: optionalText,
  customerPrice: optionalNumber,
  targetCarrierCost: optionalNumber,
  paymentTerms: z.enum(['Pay now', '7 days', '14 days', '30 days']).optional().default('14 days'),
  tailLift: z.boolean(),
  forklift: z.boolean(),
  handball: z.boolean(),
  adr: z.boolean(),
  temperatureControlled: z.boolean(),
  fragile: z.boolean(),
  deliveryTailLift: z.boolean().optional().default(false),
  deliveryForklift: z.boolean().optional().default(false),
  deliveryHandball: z.boolean().optional().default(false),
  palletType: optionalText,
  palletStackable: z.boolean().optional().nullable(),
  documentChecklist: z.array(z.string().trim().max(120)).max(30).optional().default([]),
  collectionAccessRestrictions: z.array(z.string().trim().max(300)).max(20).optional().default([]),
  deliveryAccessRestrictions: z.array(z.string().trim().max(300)).max(20).optional().default([]),
  specialRequirementsList: z.array(z.string().trim().max(300)).max(30).optional().default([]),
  freightRequirements: z.array(z.enum(POST_LOAD_FREIGHT)).max(POST_LOAD_FREIGHT.length).optional().default([]),
  isFixedPrice: z.boolean().optional().default(false),
  publicQuoteNotes: optionalText,
  operationalDetails: z.object({
    jobDescription: z.string().trim().max(100).optional(),
    bodyType: z.string().trim().max(100).optional(),
    jobType: z.enum(['Hotshot','Backload']).optional(),
    pickupMode: z.enum(['Between','At','Before','ASAP','On Time']).optional(),
    pickupWindowEnd: z.string().trim().max(10).optional(),
    deliveryMode: z.enum(['ASAP','At','By','Between','On Time']).optional(),
    deliveryWindowEnd: z.string().trim().max(10).optional(),
    loadingMetres: optionalNumber,
    cubicMetres: optionalNumber,
    waitReturn: z.boolean().optional(),
    hiab: z.boolean().optional(),
    trailer: z.boolean().optional(),
    moffett: z.boolean().optional(),
    trackedDriverPreferred: z.boolean().optional(),
    electronicQuotes: z.boolean().optional(),
    smartPayOnly: z.boolean().optional(),
    allowEuMembers: z.boolean().optional(),
    notifyRadiusMiles: z.number().int().min(1).max(100).optional(),
    repeatable: z.boolean().optional(),
  }).optional(),
  executionInstructions: optionalText,
  // Legacy input remains accepted so older clients do not break. Legacy notes
  // are execution-private by default and are never promoted to Marketplace.
  notes: optionalText,
});

const respond = (status: number, payload: Record<string, unknown>) =>
  NextResponse.json(payload, { status });

const isMissingIdempotencyColumn = (error: { code?: string | null; message?: string | null } | null | undefined) => {
  if (!error) return false;
  const code = String(error.code ?? '');
  const message = String(error.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (message.includes('creation_idempotency_key') && (message.includes('column') || message.includes('schema cache')))
  );
};

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return operationalError({
      status: 503,
      message: 'Load posting is temporarily unavailable.',
      context: 'jobs.create.config',
      retryable: true,
    });
  }
  const adminClient = supabaseAdmin;

  const token = getBearerToken(request);
  if (!token) return respond(401, { error: 'Unauthorized.' });
  const validator = supabaseValidator ?? supabaseAdmin;
  const { data: authData, error: authError } = await validator.auth.getUser(token);
  if (authError || !authData.user) return respond(401, { error: 'Unauthorized.' });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return respond(400, {
      error: 'Load details are incomplete or invalid.',
      fields: parsed.error.flatten().fieldErrors,
    });
  }
  const input = parsed.data;
  // A legacy admin may create a private operational booking without publishing.
  // Do not allow that status override to bypass marketplace readiness checks.
  if (!input.publish && input.mode === 'admin' && input.jobStatus === 'posted'
      && (input.visibility !== 'private' || input.visibilityGroupId)) {
    return respond(400, { error: 'Publishing an exchange or private-group load requires publication approval.' });
  }
  if (input.publish && input.jobStatus === 'draft') {
    return respond(400, { error: 'A published load cannot have draft status.' });
  }
  if (input.publish && input.isFixedPrice && !isValidTargetPriceGbp(input.customerPrice)) {
    return respond(400, { error: 'Fixed-price posts require a positive GBP price with no more than 2 decimal places (ex VAT).' });
  }
  if (input.loadType === 'regular_load' && !input.regularSchedule?.days.length) {
    return respond(400, { error: 'Regular Load requires at least one operating day.' });
  }
  if (input.loadType === 'daily_hire') {
    if (!input.hireEndDateTime) return respond(400, { error: 'Daily Hire requires an end time.' });
    const hireStart = new Date(input.pickupDateTime).getTime();
    const hireEnd = new Date(input.hireEndDateTime).getTime();
    if (!Number.isFinite(hireStart) || !Number.isFinite(hireEnd) || hireEnd <= hireStart) {
      return respond(400, { error: 'Daily Hire end time must be later than the hire start time.' });
    }
  }
  if (input.serviceMode === 'coload_permitted' && input.pickupTimeSlot.trim().toUpperCase() === 'ASAP') {
    return respond(400, { error: 'Backload / co-load jobs require a timed or flexible collection window, not ASAP.' });
  }

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from('company_memberships')
    .select('role_in_company')
    .eq('company_id', input.companyId)
    .eq('user_id', authData.user.id)
    .eq('status', 'active')
    .maybeSingle();
  if (membershipError) {
    return operationalError({
      status: 500,
      message: 'We could not verify your company access. Please try again.',
      context: `jobs.create.membership.company:${input.companyId}.user:${authData.user.id}`,
      cause: membershipError,
      retryable: true,
    });
  }

  const membershipRole = String(membership?.role_in_company ?? '').trim().toLowerCase();
  let canPostForCompany = ['owner', 'admin', 'dispatcher', 'fleet_manager'].includes(membershipRole);
  if (!canPostForCompany && input.mode === 'broker' && membershipRole === 'member') {
    const { data: brokerProfile, error: brokerProfileError } = await supabaseAdmin
      .from('profiles')
      .select('role,status,company_id')
      .eq('user_id', authData.user.id)
      .maybeSingle();
    if (brokerProfileError) {
      return operationalError({
        status: 500,
        message: 'We could not verify your broker workspace access. Please try again.',
        context: `jobs.create.broker-profile.company:${input.companyId}.user:${authData.user.id}`,
        cause: brokerProfileError,
        retryable: true,
      });
    }
    canPostForCompany =
      String(brokerProfile?.role ?? '').trim().toLowerCase() === 'broker'
      && String(brokerProfile?.status ?? '').trim().toLowerCase() === 'active'
      && String(brokerProfile?.company_id ?? '') === input.companyId;
  }

  if (membershipRole === 'fleet_manager') {
    const { data: activeRole, error: activeRoleError } = await supabaseAdmin.rpc('active_company_membership_role', { p_company_id: input.companyId, p_user_id: authData.user.id });
    if (activeRoleError) return respond(503, { error: 'Company posting authority could not be verified.' });
    canPostForCompany = activeRole === 'fleet_manager';
  }
  if (!membership || !canPostForCompany) return respond(403, {
    error: 'You cannot post loads for this company workspace.',
    code: 'COMPANY_MEMBERSHIP_REQUIRED',
    setupUrl: '/onboarding/resume',
  });

  if (input.publish) {
    let buyerLegalReadiness;
    try {
      buyerLegalReadiness = await getCommercialLegalReadiness(supabaseAdmin, input.companyId);
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'Current legal acceptance could not be verified. Please try again.',
        context: `jobs.create.legal-readiness.company:${input.companyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!buyerLegalReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Legal agreement evidence is temporarily unavailable.' });
    }
    if (!buyerLegalReadiness.ready) {
      return respond(409, commercialLegalReadinessPayload(
        'Review and re-accept the current XDrive legal agreements before publishing transport work.',
        buyerLegalReadiness,
        input.mode === 'broker'
          ? '/broker/account/legal-agreements'
          : input.mode === 'customer'
            ? '/customer/account/legal-agreements'
            : '/admin/settings/legal-agreements',
      ));
    }

    try {
      const risk = await getTransportBuyerRiskSnapshot(supabaseAdmin, input.companyId, 0);
      if (!risk.infrastructureAvailable || !risk.snapshot) return respond(503, { error: 'Transport buyer risk controls are temporarily unavailable.', code: 'TRANSPORT_BUYER_RISK_UNAVAILABLE' });
      if (!risk.snapshot.allowed) {
        await logTransportBuyerRiskBlockedEvent(supabaseAdmin, risk.snapshot, 'publish_blocked', authData.user.id, { operation: 'publish_job' });
        return respond(409, {
          ...transportBuyerRiskBlockedPayload(risk.snapshot),
          setupUrl: input.mode === 'admin' ? '/admin/support' : '/help',
        });
      }
    } catch (error) {
      return operationalError({ status: 503, message: 'Transport buyer exposure could not be verified. Please try again.', context: `jobs.create.buyer-risk.company:${input.companyId}`, cause: error, retryable: true });
    }

    let stripeReadiness;
    try {
      stripeReadiness = await getStripeCommercialReadiness(supabaseAdmin, input.companyId);
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'Stripe commercial readiness could not be verified. Please try again.',
        context: `jobs.create.stripe-readiness.company:${input.companyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!stripeReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Stripe commercial readiness is temporarily unavailable.' });
    }
    if (!stripeReadiness.ready) {
      return respond(409, {
        ...stripeCommercialReadinessPayload(
          'Complete and activate your company Stripe account before publishing transport work.'
        ),
        setupCompanyId: input.companyId,
      });
    }
  }

  const requestedDirectTarget = input.directBookingTarget
    ?? (input.directInviteCompanyId ? { type: 'exchange_member' as const, companyId: input.directInviteCompanyId } : null);
  let privateGroupTarget: { id: string; name: string } | null = null;
  if (input.visibility === 'private_group' || input.visibilityGroupId) {
    if (!input.visibilityGroupId) return respond(400, { error: 'Private Group visibility requires a group.' });
    const { data: group, error: groupError } = await supabaseAdmin
      .from('network_groups')
      .select('id,name,owner_company_id,allow_load_visibility')
      .eq('id', input.visibilityGroupId)
      .eq('owner_company_id', input.companyId)
      .maybeSingle();
    if (groupError) return respond(503, { error: 'Private Group visibility could not be verified.' });
    if (!group || group.allow_load_visibility !== true) return respond(403, { error: 'This Private Group cannot receive load visibility.' });
    const { count: memberCount, error: memberError } = await supabaseAdmin
      .from('network_group_members')
      .select('company_id', { count: 'exact', head: true })
      .eq('group_id', group.id);
    if (memberError) return respond(503, { error: 'Private Group members could not be verified.' });
    if (!memberCount) return respond(409, { error: 'Add at least one company to the Private Group before publishing a load to it.' });
    privateGroupTarget = { id: group.id, name: group.name };
  }
  const exchangeTargetCompanyId = requestedDirectTarget?.type === 'exchange_member' ? requestedDirectTarget.companyId : null;
  if (requestedDirectTarget && !input.publish) {
    return respond(400, { error: 'Direct Booking requires the booking to be confirmed rather than saved as a draft.' });
  }

  let directInviteTarget: { id: string; name: string | null } | null = null;
  let internalDirectTarget: { driverId: string; vehicleId: string } | null = null;
  const externalDirectTarget = requestedDirectTarget?.type === 'external_subcontractor' ? requestedDirectTarget : null;

  if (exchangeTargetCompanyId) {
    if (exchangeTargetCompanyId === input.companyId) {
      return respond(400, { error: 'A company cannot send a Direct Booking to itself.' });
    }
    const { data: target, error: targetError } = await supabaseAdmin
      .from('companies')
      .select('id, name, status')
      .eq('id', exchangeTargetCompanyId)
      .maybeSingle();
    if (targetError) {
      return operationalError({
        status: 503,
        message: 'The selected Direct Booking carrier could not be verified. Please try again.',
        context: `jobs.create.direct-target:${exchangeTargetCompanyId}`,
        cause: targetError,
        retryable: true,
      });
    }
    if (!target || String(target.status ?? '').trim().toLowerCase() !== 'active') {
      return respond(409, { error: 'The selected Direct Booking carrier is no longer active.' });
    }
    const blockState = await areCompaniesBlocked(supabaseAdmin, input.companyId, String(target.id));
    if (blockState.error) return respond(503, { error: 'Member block status could not be verified. Please retry.' });
    if (blockState.blocked) return respond(403, { error: 'Direct Booking is unavailable because commercial interaction between these companies is blocked.' });

    let directCarrierLegalReadiness;
    try {
      directCarrierLegalReadiness = await getCommercialLegalReadiness(supabaseAdmin, String(target.id));
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'The selected carrier legal readiness could not be verified. Please try again.',
        context: `jobs.create.direct-target-legal:${exchangeTargetCompanyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!directCarrierLegalReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Legal agreement evidence is temporarily unavailable.' });
    }
    if (!directCarrierLegalReadiness.ready) {
      return respond(409, commercialLegalReadinessPayload(
        'This carrier must re-accept the current XDrive legal agreements before it can receive a Direct Booking.',
        directCarrierLegalReadiness,
      ));
    }

    let directCarrierStripeReadiness;
    try {
      directCarrierStripeReadiness = await getStripeCommercialReadiness(supabaseAdmin, String(target.id));
    } catch (error) {
      return operationalError({
        status: 503,
        message: 'The selected carrier Stripe commercial readiness could not be verified. Please try again.',
        context: `jobs.create.direct-target-stripe:${exchangeTargetCompanyId}`,
        cause: error,
        retryable: true,
      });
    }
    if (!directCarrierStripeReadiness.infrastructureAvailable) {
      return respond(503, { error: 'Stripe commercial readiness is temporarily unavailable.' });
    }
    if (!directCarrierStripeReadiness.ready) {
      return respond(409, stripeCommercialReadinessPayload(
        'This carrier cannot receive a Direct Booking until its Stripe account is fully activated.'
      ));
    }

    directInviteTarget = { id: String(target.id), name: typeof target.name === 'string' ? target.name : null };
  }

  if (requestedDirectTarget?.type === 'internal_resource') {
    const [{ data: driver, error: driverError }, { data: vehicle, error: vehicleError }] = await Promise.all([
      supabaseAdmin
        .from('drivers')
        .select('id, company_id, status')
        .eq('id', requestedDirectTarget.driverId)
        .eq('company_id', input.companyId)
        .maybeSingle(),
      supabaseAdmin
        .from('vehicles')
        .select('id, company_id, status, assigned_driver_id')
        .eq('id', requestedDirectTarget.vehicleId)
        .eq('company_id', input.companyId)
        .maybeSingle(),
    ]);
    if (driverError || vehicleError) {
      return operationalError({
        status: 503,
        message: 'Internal Direct Booking resources could not be verified. Please retry.',
        context: `jobs.create.internal-direct.company:${input.companyId}`,
        cause: driverError ?? vehicleError,
        retryable: true,
      });
    }
    if (!driver || String(driver.status ?? '').toLowerCase() !== 'active') {
      return respond(409, { error: 'The selected internal driver is not active in this company.' });
    }
    if (!vehicle || String(vehicle.status ?? '').toLowerCase() !== 'active') {
      return respond(409, { error: 'The selected internal vehicle is not active in this company.' });
    }
    if (vehicle.assigned_driver_id && String(vehicle.assigned_driver_id) !== String(driver.id)) {
      return respond(409, { error: 'The selected vehicle is already assigned to another driver.' });
    }

    const { data: readinessRows, error: readinessError } = await supabaseAdmin.rpc('driver_operational_eligibility', {
      p_driver_id: driver.id,
    });
    if (readinessError) {
      return operationalError({
        status: 503,
        message: 'Internal Direct Booking readiness could not be verified. Please retry.',
        context: `jobs.create.internal-direct.readiness:${driver.id}`,
        cause: readinessError,
        retryable: true,
      });
    }
    const readiness = Array.isArray(readinessRows) ? readinessRows[0] : readinessRows;
    const canonicalVehicleId = readiness?.vehicle_id ? String(readiness.vehicle_id) : null;
    if (readiness?.eligible !== true || !canonicalVehicleId) {
      const blockers = Array.isArray(readiness?.blockers) ? readiness.blockers.map(String).filter(Boolean) : [];
      return respond(409, {
        error: blockers.length
          ? `The selected internal driver/vehicle is not operationally eligible: ${blockers.join(', ')}.`
          : 'The selected internal driver/vehicle is not operationally eligible.',
      });
    }
    if (canonicalVehicleId !== String(vehicle.id)) {
      return respond(409, { error: 'The selected vehicle is not the canonical eligible vehicle for this driver.' });
    }

    internalDirectTarget = { driverId: String(driver.id), vehicleId: canonicalVehicleId };
  }

  let exchangeAutoExpireHours = 72;
  if (input.publish && !requestedDirectTarget) {
    const flags = await getFeatureFlags(supabaseAdmin, ['exchange_marketplace']);
    if (!flags.get('exchange_marketplace')) {
      return respond(503, { error: 'The exchange marketplace is currently disabled. You can save this job as a draft.' });
    }
    const { getGlobalSettingNumber } = await import('../../_lib/platformFlags');
    exchangeAutoExpireHours = await getGlobalSettingNumber(supabaseAdmin, 'exchange_auto_expire_hours');
  }

  const complianceBlockPosting = input.publish
    ? await getGlobalSettingBoolean(supabaseAdmin, 'compliance_block_posting')
    : false;
  if (complianceBlockPosting) {
    const { data: company, error: companyError } = await supabaseAdmin
      .from('companies')
      .select('status')
      .eq('id', input.companyId)
      .maybeSingle();
    if (companyError) {
      return operationalError({
        status: 503,
        message: 'Company compliance status could not be verified. Please try again.',
        context: `jobs.create.compliance.company:${input.companyId}`,
        cause: companyError,
        retryable: true,
      });
    }
    if (!company?.status) {
      return operationalError({
        status: 503,
        message: 'Company compliance status could not be verified. Please try again.',
        context: `jobs.create.compliance-missing.company:${input.companyId}`,
        retryable: true,
      });
    }
    const companyStatus = String(company.status).toLowerCase();
    if (!['active', 'fully_active', 'active_with_warnings'].includes(companyStatus)) {
      return respond(403, { error: 'Your company account is not in good standing. Job posting is blocked until compliance issues are resolved.' });
    }
  }

  const verifyMultiDropReplay = async (job: { id: string; status: unknown; current_status: unknown }) => {
    if (input.additionalStops.length === 0) return null;
    const expectedStopCount = input.additionalStops.length + 2;
    const { count, error } = await adminClient
      .from('job_stops')
      .select('id', { count: 'exact', head: true })
      .eq('job_id', job.id);
    if (error) {
      return operationalError({
        status: 503,
        message: 'We could not verify the saved multi-drop route. Please try again.',
        context: `jobs.create.multidrop-replay.job:${job.id}`,
        cause: error,
        retryable: true,
      });
    }
    const expectedPublishedStatus = requestedDirectTarget?.type === 'internal_resource'
      ? 'allocated'
      : requestedDirectTarget?.type === 'external_subcontractor'
        ? 'awarded'
        : 'posted';
    if (count !== expectedStopCount || (input.publish && String(job.status) !== expectedPublishedStatus)) {
      return respond(409, {
        error: 'An earlier multi-drop save did not finish cleanly. Open the draft and retry before publishing.',
      });
    }
    return null;
  };

  const ensureCreationEvent = async (job: { id: string; status: unknown }) => {
    const creationAction = String(job.status) === 'draft'
      ? 'load_draft_saved'
      : requestedDirectTarget
        ? requestedDirectTarget.type === 'internal_resource'
          ? 'direct_booking_internal_allocated'
          : requestedDirectTarget.type === 'external_subcontractor'
            ? 'direct_booking_external_confirmed'
            : 'direct_booking_sent'
        : 'load_published';
    const eventType = 'created';
    const { data: existingEvent, error: existingEventError } = await adminClient
      .from('job_tracking_events')
      .select('id')
      .eq('job_id', job.id)
      .eq('event_type', eventType)
      .eq('created_by', authData.user.id)
      .limit(1)
      .maybeSingle();
    if (existingEventError) {
      return operationalError({
        status: 503,
        message: 'The load was saved, but its audit event could not be verified. Please retry.',
        context: `jobs.create.audit-check.job:${job.id}`,
        cause: existingEventError,
        retryable: true,
        reason: 'The platform could not verify the audit history for this saved load.',
        resolution: 'Retry once. If the warning returns, the saved load remains intact and XDrive support can use the error reference to repair the audit record.',
      });
    }
    if (existingEvent) return null;

    const eventTime = new Date().toISOString();
    const { error: eventError } = await adminClient.from('job_tracking_events').insert({
      job_id: job.id,
      load_id: null,
      event_type: eventType,
      event_time: eventTime,
      user_id: authData.user.id,
      created_by: authData.user.id,
      message: creationAction === 'load_draft_saved'
        ? 'Load draft saved.'
        : creationAction === 'direct_booking_sent'
          ? 'Direct Booking sent to the selected carrier.'
          : creationAction === 'direct_booking_internal_allocated'
            ? 'Direct Booking allocated to an internal driver and vehicle.'
            : creationAction === 'direct_booking_external_confirmed'
              ? 'Direct Booking confirmed with an external subcontractor.'
              : 'Load published to the carrier marketplace.',
      meta: {
        company_id: input.companyId,
        source: input.mode,
        creation_action: creationAction,
        visibility: directInviteTarget ? 'direct' : requestedDirectTarget ? 'private' : privateGroupTarget ? 'private_group' : (input.publish ? 'exchange' : 'private'),
        visibility_group_id: privateGroupTarget?.id ?? null,
        visibility_group_name: privateGroupTarget?.name ?? null,
        direct_booking_target_type: requestedDirectTarget?.type ?? null,
        load_type: input.loadType,
      },
    });
    if (eventError) {
      return operationalError({
        status: 503,
        message: 'The load was saved, but its audit event could not be recorded. Please retry.',
        context: `jobs.create.audit-insert.job:${job.id}`,
        cause: eventError,
        retryable: true,
        reason: 'The load itself was saved, but the separate audit-history record was rejected by the audit store.',
        resolution: 'Do not repost the load. Retry once to repair the missing audit event; if it still fails, use the error reference shown here.',
      });
    }
    return null;
  };

  let idempotencyAvailable = true;
  const existingResult = await supabaseAdmin
    .from('jobs')
    .select('id, status, current_status')
    .eq('company_id', input.companyId)
    .eq('creation_idempotency_key', input.idempotencyKey)
    .maybeSingle();

  if (existingResult.error) {
    if (isMissingIdempotencyColumn(existingResult.error)) {
      if (input.requireIdempotency) return respond(503, { error: 'Duplicate protection is temporarily unavailable. No load was created.' });
      idempotencyAvailable = false;
    } else {
      return operationalError({
        status: 500,
        message: 'We could not verify whether this load was already submitted. Please try again.',
        context: `jobs.create.idempotency-check.company:${input.companyId}`,
        cause: existingResult.error,
        retryable: true,
      });
    }
  }
  if (existingResult.data) {
    const replayBlock = await verifyMultiDropReplay(existingResult.data);
    if (replayBlock) return replayBlock;
    const auditBlock = await ensureCreationEvent(existingResult.data);
    if (auditBlock) return auditBlock;
    return respond(200, { job: existingResult.data, replayed: true, idempotencyProtected: true });
  }

  const freightRequirements = normalizeFreightRequirements(input.freightRequirements);
  const freightFlags = freightHandlingFlags(freightRequirements, input);
  const specialRequirements = [
    ...input.specialRequirementsList,
    ...freightRequirements.map(label => `Freight: ${label}`),
    input.tailLift && 'Tail lift required',
    input.forklift && 'Forklift available at collection',
    input.handball && 'Handball required',
    freightFlags.adr && 'ADR required',
    freightFlags.temperatureControlled && 'Temperature controlled',
    freightFlags.fragile && 'Fragile goods',
    input.additionalStops.length > 0 && `${input.additionalStops.length} additional stop${input.additionalStops.length === 1 ? '' : 's'}`,
  ].filter(Boolean).join(', ');

  const now = new Date().toISOString();
  const requestedStatus = internalDirectTarget
    ? 'allocated'
    : externalDirectTarget
      ? 'awarded'
      : input.mode === 'admin' && input.jobStatus
        ? input.jobStatus
        : (input.publish ? 'posted' : 'draft');
  const requestedVisibility = directInviteTarget
    ? 'direct'
    : requestedDirectTarget
      ? 'private'
      : privateGroupTarget
        ? 'private_group'
        : (input.mode === 'admin' ? (input.visibility ?? (input.publish ? 'exchange' : 'private')) : (input.publish ? 'exchange' : 'private'));
  const wantsExchangePublication = requestedStatus === 'posted' && requestedVisibility !== 'private' && !externalDirectTarget && !internalDirectTarget;
  const deferPublication = wantsExchangePublication && input.additionalStops.length > 0;
  const publishedVisibility = requestedStatus === 'draft' ? 'private' : requestedVisibility;
  const status = deferPublication ? 'draft' : requestedStatus;
  const executionInstructions = input.executionInstructions || input.notes || null;
  const loadDetails = JSON.stringify({
    schema: 'xdrive_load_details_v2',
    source: input.mode === 'broker' ? 'broker_workspace_v3' : input.mode === 'admin' ? 'admin_workspace_v3' : 'customer_workspace_v3',
    targetCarrierCost: input.targetCarrierCost ?? null,
    dimensionsCm: {
      length: input.lengthCm ?? null,
      width: input.widthCm ?? null,
      height: input.heightCm ?? null,
    },
    publicQuoteNotes: input.publicQuoteNotes || null,
    operationalDetails: input.operationalDetails ?? null,
    freightRequirements,
    stopContacts: buildStopContacts(input),
    additionalStopCount: input.additionalStops.length,
    // `notes` is retained as the backwards-compatible execution-private key.
    notes: executionInstructions,
    executionInstructions,
    loadType: input.loadType,
    regularSchedule: input.loadType === 'regular_load' ? input.regularSchedule ?? null : null,
    hireEndDateTime: input.loadType === 'daily_hire' ? input.hireEndDateTime ?? null : null,
  });

  const routeMetrics = await calculateJobRouteMetrics([
    input.pickupPostcode,
    ...input.additionalStops.map((stop) => stop.postcode),
    input.deliveryPostcode,
  ]);

  const row: Record<string, unknown> = {
    company_id: input.companyId,
    created_by: authData.user.id,
    status,
    current_status: status,
    pickup_location: `${input.pickupAddress}, ${input.pickupPostcode.toUpperCase()}`,
    pickup_city: publicTown(input.pickupTown) || null,
    pickup_postcode: input.pickupPostcode.toUpperCase(),
    pickup_datetime: input.pickupDateTime,
    pickup_time_slot: input.pickupTimeSlot,
    delivery_location: `${input.deliveryAddress}, ${input.deliveryPostcode.toUpperCase()}`,
    delivery_city: publicTown(input.deliveryTown) || null,
    delivery_postcode: input.deliveryPostcode.toUpperCase(),
    delivery_datetime: input.deliveryDateTime || null,
    delivery_time_slot: input.deliveryTimeSlot,
    pickup_lat: routeMetrics?.pickupLat ?? null,
    pickup_lng: routeMetrics?.pickupLng ?? null,
    delivery_lat: routeMetrics?.deliveryLat ?? null,
    delivery_lng: routeMetrics?.deliveryLng ?? null,
    job_distance_miles: routeMetrics?.distanceMiles ?? null,
    job_distance_minutes: routeMetrics?.durationMinutes ?? null,
    collection_contact_name: input.collectionContact || null,
    collection_contact_phone: input.collectionPhone || null,
    delivery_contact_name: input.deliveryContact || null,
    delivery_contact_phone: input.deliveryPhone || null,
    client_name: input.clientName || null,
    client_email: input.clientEmail || null,
    client_phone: input.clientPhone || null,
    customer_reference: input.customerReference || null,
    purchase_order_number: input.purchaseOrder || null,
    booking_reference: input.bookingReference || null,
    vehicle_type: labelToVehicleType(input.vehicleLabel),
    requested_vehicle_label: input.vehicleLabel,
    cargo_type: labelToCargoType(input.cargoLabel),
    requested_cargo_label: input.cargoLabel,
    weight_kg: input.weightKg ?? null,
    pallets: input.pallets ?? null,
    items: input.itemCount ?? input.pallets ?? null,
    pallet_type: input.palletType || null,
    pallet_stackable: input.palletStackable ?? null,
    length_cm: input.lengthCm ?? null,
    width_cm: input.widthCm ?? null,
    height_cm: input.heightCm ?? null,
    cargo_value_gbp: input.cargoValueGbp ?? null,
    budget_amount: input.isFixedPrice ? input.customerPrice ?? null : null,
    collection_tail_lift_required: input.tailLift,
    collection_forklift_available: input.forklift,
    collection_handball_required: input.handball,
    delivery_tail_lift_required: input.deliveryTailLift,
    delivery_forklift_available: input.deliveryForklift,
    delivery_handball_required: input.deliveryHandball,
    document_checklist: input.documentChecklist,
    access_restrictions: [
      ...input.collectionAccessRestrictions.map((value) => `Collection: ${value}`),
      ...input.deliveryAccessRestrictions.map((value) => `Delivery: ${value}`),
    ].join(', ') || null,
    is_fixed_price: input.isFixedPrice,
    special_requirements: specialRequirements || null,
    load_details: loadDetails,
    load_type: input.loadType,
    proximity_alerts_enabled: input.proximityAlertsEnabled,
    pickup_proximity_alert_enabled: input.proximityAlertsEnabled,
    delivery_proximity_alert_enabled: input.proximityAlertsEnabled,
    pickup_alert_radius_miles: input.pickupAlertRadiusMiles,
    delivery_alert_radius_miles: input.deliveryAlertRadiusMiles,
    alert_on_site_pickup_enabled: true,
    alert_loaded_enabled: true,
    alert_on_site_delivery_enabled: true,
    alert_pod_submitted_enabled: true,
    smart_alert_in_app_enabled: true,
    smart_alert_email_enabled: false,
    smart_alert_push_enabled: false,
    smart_alerts_updated_at: input.proximityAlertsEnabled ? now : null,
    recurrence_rule: input.loadType === 'regular_load' ? input.regularSchedule ?? null : null,
    hire_end_datetime: input.loadType === 'daily_hire' ? input.hireEndDateTime ?? null : null,
    direct_booking_target_type: requestedDirectTarget?.type ?? null,
    external_subcontractor_name: externalDirectTarget?.contactName ?? null,
    external_subcontractor_company: externalDirectTarget?.companyName ?? null,
    external_subcontractor_email: externalDirectTarget?.email || null,
    external_subcontractor_phone: externalDirectTarget?.phone ?? null,
    external_subcontractor_payment_terms: externalDirectTarget?.paymentTerms ?? null,
    assigned_driver_id: internalDirectTarget?.driverId ?? null,
    vehicle_id: internalDirectTarget?.vehicleId ?? null,
    assigned_company_id: internalDirectTarget ? input.companyId : null,
    agreed_rate: externalDirectTarget?.agreedRate ?? null,
    payment_terms: externalDirectTarget?.paymentTerms ?? input.paymentTerms,
    exchange_visibility: deferPublication ? 'private' : publishedVisibility,
    direct_invite_company_id: directInviteTarget?.id ?? null,
    visibility_group_id: privateGroupTarget?.id ?? null,
    exchange_posted_at: deferPublication ? null : (wantsExchangePublication ? now : null),
    exchange_expires_at: deferPublication
      ? null
      : (wantsExchangePublication
        ? new Date(Date.now() + exchangeAutoExpireHours * 60 * 60 * 1000).toISOString()
        : null),
    updated_at: now,
  };
  if (input.serviceMode) row.service_mode = input.serviceMode;
  if (idempotencyAvailable) row.creation_idempotency_key = input.idempotencyKey;

  let insertResult = await supabaseAdmin
    .from('jobs')
    .insert(row)
    .select('id, status, current_status')
    .single();

  if (insertResult.error && idempotencyAvailable && isMissingIdempotencyColumn(insertResult.error)) {
    if (input.requireIdempotency) return respond(503, { error: 'Duplicate protection is temporarily unavailable. No load was created.' });
    idempotencyAvailable = false;
    delete row.creation_idempotency_key;
    insertResult = await supabaseAdmin
      .from('jobs')
      .insert(row)
      .select('id, status, current_status')
      .single();
  }

  if (insertResult.error?.code === '23505' && idempotencyAvailable) {
    const { data: replay, error: replayError } = await supabaseAdmin
      .from('jobs')
      .select('id, status, current_status')
      .eq('company_id', input.companyId)
      .eq('creation_idempotency_key', input.idempotencyKey)
      .maybeSingle();
    if (replayError) {
      return operationalError({
        status: 500,
        message: 'The load may already have been submitted, but we could not verify it. Please refresh before trying again.',
        context: `jobs.create.idempotency-replay.company:${input.companyId}`,
        cause: replayError,
        retryable: true,
      });
    }
    if (replay) {
      const replayBlock = await verifyMultiDropReplay(replay);
      if (replayBlock) return replayBlock;
      return respond(200, { job: replay, replayed: true, idempotencyProtected: true });
    }
  }
  if (insertResult.error) {
    return operationalError({
      status: 500,
      message: input.publish
        ? 'We could not publish this load to the marketplace. Please try again.'
        : 'We could not save this load. Please try again.',
      context: `jobs.create.insert.company:${input.companyId}.mode:${input.mode}.publish:${input.publish}`,
      cause: insertResult.error,
      retryable: true,
    });
  }

  let createdJob = insertResult.data;
  if (input.additionalStops.length > 0) {
    const stopRows = [
      {
        job_id: createdJob.id,
        sequence: 1,
        stop_type: 'collection',
        address: input.pickupAddress,
        postcode: input.pickupPostcode.toUpperCase(),
        company_name: input.collectionCompany || null,
        contact_name: input.collectionContact || null,
        contact_phone: input.collectionPhone || null,
        window_start: input.pickupDateTime,
        instructions: null,
      },
      ...input.additionalStops.map((stop, index) => ({
        job_id: createdJob.id,
        sequence: index + 2,
        stop_type: stop.type,
        address: stop.address,
        postcode: stop.postcode.toUpperCase(),
        company_name: stop.company || null,
        contact_name: stop.contact || null,
        contact_phone: stop.phone || null,
        window_start: stop.dateTime || null,
        window_end: stop.endDateTime || null,
        instructions: [stop.timeMode ? "Schedule: "+stop.timeMode : null, stop.instructions].filter(Boolean).join("\n") || null,
      })),
      {
        job_id: createdJob.id,
        sequence: input.additionalStops.length + 2,
        stop_type: 'delivery',
        address: input.deliveryAddress,
        postcode: input.deliveryPostcode.toUpperCase(),
        company_name: input.deliveryCompany || null,
        contact_name: input.deliveryContact || null,
        contact_phone: input.deliveryPhone || null,
        window_start: input.deliveryDateTime || null,
        instructions: null,
      },
    ];

    const { error: stopsError } = await supabaseAdmin
      .from('job_stops')
      .insert(stopRows);
    if (stopsError) {
      const cleanup = await supabaseAdmin
        .from('jobs')
        .delete()
        .eq('id', createdJob.id)
        .eq('company_id', input.companyId);
      return operationalError({
        status: 500,
        message: cleanup.error
          ? 'The multi-drop route could not be saved cleanly. Please contact support before retrying this load.'
          : 'We could not save the multi-drop route. The load was not published. Please try again.',
        context: `jobs.create.multidrop-stops.job:${createdJob.id}.cleanup:${cleanup.error ? 'failed' : 'ok'}`,
        cause: stopsError,
        retryable: !cleanup.error,
      });
    }

    if (deferPublication) {
      const { data: publishedJob, error: publishError } = await supabaseAdmin
        .from('jobs')
        .update({
          status: 'posted',
          current_status: 'posted',
          exchange_visibility: publishedVisibility,
          direct_invite_company_id: directInviteTarget?.id ?? null,
          visibility_group_id: privateGroupTarget?.id ?? null,
          exchange_posted_at: now,
          exchange_expires_at: new Date(Date.now() + exchangeAutoExpireHours * 60 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', createdJob.id)
        .eq('company_id', input.companyId)
        .eq('status', 'draft')
        .select('id, status, current_status')
        .single();
      if (publishError || !publishedJob) {
        const cleanup = await supabaseAdmin
          .from('jobs')
          .delete()
          .eq('id', createdJob.id)
          .eq('company_id', input.companyId);
        return operationalError({
          status: 500,
          message: cleanup.error
            ? 'The multi-drop load could not be published cleanly. Please contact support before retrying.'
            : 'We could not publish the multi-drop load. The draft was removed; please try again.',
          context: `jobs.create.multidrop-publish.job:${createdJob.id}.cleanup:${cleanup.error ? 'failed' : 'ok'}`,
          cause: publishError ?? new Error('Multi-drop publish returned no job.'),
          retryable: !cleanup.error,
        });
      }
      createdJob = publishedJob;
    }
  }

  const auditBlock = await ensureCreationEvent(createdJob);
  if (auditBlock) return auditBlock;

  return respond(201, {
    job: createdJob,
    replayed: false,
    idempotencyProtected: idempotencyAvailable,
    directBooking: directInviteTarget
      ? { type: 'exchange_member', companyId: directInviteTarget.id, companyName: directInviteTarget.name }
      : externalDirectTarget
        ? { type: 'external_subcontractor', companyName: externalDirectTarget.companyName ?? null, contactName: externalDirectTarget.contactName }
        : internalDirectTarget
          ? { type: 'internal_resource', driverId: internalDirectTarget.driverId, vehicleId: internalDirectTarget.vehicleId }
          : null,
  });
}

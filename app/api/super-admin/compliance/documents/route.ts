import { driverIdentityLabel, vehicleRegistrationLabel } from '../../../../super-admin/_lib/fleetIdentity';
import { applyDocumentFilters, parseDocumentFilters, type DocumentFilters } from './documentFilters';
import { readDocumentWindow, readMergedDocumentPage } from './readDocumentWindow';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../../_lib/supabaseAdmin';
import { getFeatureFlag, getGlobalSettingNumber } from '../../../_lib/platformFlags';
import { verifyPlatformOwner } from '../../_lib/verifyPlatformOwner';

const respond = (status: number, payload: Record<string, unknown>) =>
  NextResponse.json(payload, { status });

const familySchema = z.enum(['driver', 'vehicle', 'company', 'identity']);
type DocumentFamily = z.infer<typeof familySchema>;
type DbRow = Record<string, unknown>;

type DocumentRow = {
  id: string;
  document_family: DocumentFamily;
  entity_type: DocumentFamily;
  entity_name: string;
  company_name: string;
  doc_type: string;
  status: string;
  expiry_date: string | null;
  issued_date: string | null;
  created_at: string;
  is_expired: boolean;
  file_available: boolean;
};

const viewSchema = z.object({
  documentFamily: familySchema,
  id: z.string().uuid(),
});

const reviewSchema = viewSchema.extend({
  action: z.enum(['approve', 'reject', 'request_update']),
  reason: z.string().trim().max(5000).optional(),
});

const text = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

const nullableText = (value: unknown): string | null => {
  const resolved = text(value);
  return resolved || null;
};

const objectValue = (value: unknown): DbRow =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as DbRow) : {};

const rows = (value: unknown): DbRow[] =>
  Array.isArray(value) ? (value as DbRow[]) : [];

const sourceFor = (family: DocumentFamily) => {
  if (family === 'driver') {
    return {
      table: 'driver_documents',
      bucket: 'driver-docs',
      statusColumn: 'status',
      approvedStatus: 'approved',
      rejectedStatus: 'rejected',
      reviewerColumn: 'verified_by',
      reviewedAtColumn: 'verified_at',
      reasonColumn: 'rejection_reason',
    } as const;
  }

  if (family === 'vehicle') {
    return {
      table: 'vehicle_documents',
      bucket: 'vehicle-docs',
      statusColumn: 'status',
      approvedStatus: 'approved',
      rejectedStatus: 'rejected',
      reviewerColumn: 'verified_by',
      reviewedAtColumn: 'verified_at',
      reasonColumn: 'rejection_reason',
    } as const;
  }

  if (family === 'company') {
    return {
      table: 'company_documents',
      bucket: 'onboarding-documents',
      statusColumn: 'status',
      approvedStatus: 'approved',
      rejectedStatus: 'rejected',
      reviewerColumn: 'reviewed_by',
      reviewedAtColumn: 'reviewed_at',
      reasonColumn: 'review_notes',
    } as const;
  }

  return {
    table: 'driver_identity_documents',
    bucket: 'onboarding-documents',
    statusColumn: 'verification_status',
    approvedStatus: 'verified',
    rejectedStatus: 'rejected',
    reviewerColumn: 'reviewed_by',
    reviewedAtColumn: 'reviewed_at',
    reasonColumn: 'review_notes',
  } as const;
};

const auditTargetTypeFor = (family: DocumentFamily) => `${family}_document`;

const auditTargetNameFor = (family: DocumentFamily, docType: unknown, documentId: string) => {
  const resolvedType = text(docType);
  return resolvedType || `${family} document ${documentId}`;
};

const resolveStorageObject = (
  rawPath: string,
  fallbackBucket: string,
): { bucket: string; objectPath: string } | null => {
  const value = rawPath.trim();
  if (!value) return null;

  if (!/^https?:\/\//i.test(value)) {
    return { bucket: fallbackBucket, objectPath: value.replace(/^\/+/, '') };
  }

  try {
    const url = new URL(value);
    const marker = '/storage/v1/object/';
    const markerIndex = url.pathname.indexOf(marker);
    if (markerIndex < 0) return null;

    const parts = url.pathname
      .slice(markerIndex + marker.length)
      .split('/')
      .filter(Boolean);
    if (parts.length < 3) return null;

    const accessMode = parts.shift();
    if (!['sign', 'public', 'authenticated'].includes(accessMode ?? '')) return null;

    const bucket = decodeURIComponent(parts.shift() ?? '');
    const objectPath = parts.map((part) => decodeURIComponent(part)).join('/');
    if (!bucket || bucket !== fallbackBucket || !objectPath) return null;
    return { bucket: fallbackBucket, objectPath };
  } catch {
    return null;
  }
};

const fetchVehicleOwners = async (vehicleIds: string[]) => {
  if (!supabaseAdmin || vehicleIds.length === 0) return { data: [] as DbRow[], error: null };

  const primary = await supabaseAdmin
    .from('vehicles')
    .select('id, registration, reg_plate, reg, company_id')
    .in('id', vehicleIds);

  if (!primary.error) return { data: rows(primary.data), error: null };
  if (primary.error.code !== '42703') return { data: [] as DbRow[], error: primary.error };

  const legacy = await supabaseAdmin
    .from('vehicles')
    .select('id, reg_plate, company_id')
    .in('id', vehicleIds);

  return { data: rows(legacy.data), error: legacy.error };
};

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return respond(503, { error: 'Server auth is not configured.' });
  }

  const owner = await verifyPlatformOwner(request);
  if (!owner) return respond(403, { error: 'Forbidden: platform owner role required.' });

  const params = new URL(request.url).searchParams;
  const positiveInt = (value: string | null, fallback: number) => {
    const number = Number(value ?? fallback);
    return Number.isSafeInteger(number) && number > 0 ? number : fallback;
  };
  const limit = Math.min(positiveInt(params.get('limit'), 50), 500);
  const page = positiveInt(params.get('page'), 1);
  const family = params.get('family');
  if (family && !familySchema.safeParse(family).success) return respond(400, { error: 'Invalid document family.' });
  const requested = page * limit;
  if (!Number.isSafeInteger(requested)) return respond(400, { error: 'Select a narrower document family or page range.' });

  let filters: DocumentFilters;
  try { filters = parseDocumentFilters(params); } catch (cause) { return respond(400, { error: cause instanceof Error ? cause.message : 'Invalid document filters.' }); }
  const filterToday = new Date().toISOString().slice(0, 10);
  const filterWarningDays = await getGlobalSettingNumber(supabaseAdmin, 'doc_expiry_warning_days');
  const filterWarningDate = new Date(`${filterToday}T00:00:00Z`);
  filterWarningDate.setUTCDate(filterWarningDate.getUTCDate() + filterWarningDays);
  const filterWarningCutoff = filterWarningDate.toISOString().slice(0, 10);

  const sources = [
    { family: 'driver', table: 'driver_documents', columns: 'id, driver_id, doc_type, status, expiry_date, issued_date, created_at, file_path' },
    { family: 'vehicle', table: 'vehicle_documents', columns: 'id, vehicle_id, doc_type, status, expiry_date, issued_date, created_at, file_path' },
    { family: 'company', table: 'company_documents', columns: 'id, company_id, onboarding_application_id, doc_type, status, expiry_date, issued_date, created_at, file_path' },
    { family: 'identity', table: 'driver_identity_documents', columns: 'id, onboarding_application_id, doc_type, verification_status, expiry_date, issued_date, created_at, file_path' },
  ];
  const readers = sources.map(source => async (from: number, to: number) => {
    const query = supabaseAdmin!.from(source.table).select(source.columns, { count: 'exact' });
    const result = await applyDocumentFilters(query, source.family, filters, filterToday, filterWarningCutoff)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to);
    return { data: rows(result.data), error: result.error, count: result.count };
  });
  const [driverResult, vehicleResult, companyResult, identityResult] = family
    ? await Promise.all(readers.map((reader, index) => sources[index].family === family
      ? readDocumentWindow(reader, (page - 1) * limit, requested - 1)
      : Promise.resolve({ data: [] as DbRow[], error: null, count: 0 })))
    : await readMergedDocumentPage(readers, (page - 1) * limit, limit);
  const sourceError = [driverResult.error, vehicleResult.error, companyResult.error, identityResult.error].find(Boolean);
  if (sourceError) return respond(500, { error: sourceError.message });

  const driverDocuments = rows(driverResult.data);
  const vehicleDocuments = rows(vehicleResult.data);
  const companyDocuments = rows(companyResult.data);
  const identityDocuments = rows(identityResult.data);

  const driverIds = Array.from(new Set(driverDocuments.map((row) => text(row.driver_id)).filter(Boolean)));
  const vehicleIds = Array.from(new Set(vehicleDocuments.map((row) => text(row.vehicle_id)).filter(Boolean)));
  const applicationIds = Array.from(
    new Set(
      [...companyDocuments, ...identityDocuments]
        .map((row) => text(row.onboarding_application_id))
        .filter(Boolean),
    ),
  );

  const [driversResult, vehiclesResult, applicationsResult] = await Promise.all([
    driverIds.length
      ? supabaseAdmin.from('drivers').select('id, display_name, full_name, name, email, company_id').in('id', driverIds)
      : Promise.resolve({ data: [], error: null }),
    fetchVehicleOwners(vehicleIds),
    applicationIds.length
      ? supabaseAdmin
          .from('onboarding_applications')
          .select('id, email, account_type, company_id, payload')
          .in('id', applicationIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const relatedError = [driversResult.error, vehiclesResult.error, applicationsResult.error].find(Boolean);
  if (relatedError) return respond(500, { error: relatedError.message });

  const driverById = new Map(rows(driversResult.data).map((row) => [text(row.id), row]));
  const vehicleById = new Map(vehiclesResult.data.map((row) => [text(row.id), row]));
  const applicationById = new Map(rows(applicationsResult.data).map((row) => [text(row.id), row]));

  const companyIds = Array.from(
    new Set(
      [
        ...Array.from(driverById.values()).map((row) => text(row.company_id)),
        ...Array.from(vehicleById.values()).map((row) => text(row.company_id)),
        ...companyDocuments.map((row) => text(row.company_id)),
        ...Array.from(applicationById.values()).map((row) => text(row.company_id)),
      ].filter(Boolean),
    ),
  );

  const companyResultRows = companyIds.length
    ? await supabaseAdmin.from('companies').select('id, name').in('id', companyIds)
    : { data: [], error: null };
  if (companyResultRows.error) return respond(500, { error: companyResultRows.error.message });

  const companyNameById = new Map(
    rows(companyResultRows.data).map((row) => [text(row.id), text(row.name, 'Unknown Company')]),
  );
  // PR-0.3: Read configurable expiry warning window from global settings.
  const expiryWarningDays = filterWarningDays;
  const warningThreshold = filterWarningCutoff;

  const today = filterToday;
  const output: DocumentRow[] = [];

  for (const document of driverDocuments) {
    const driver = driverById.get(text(document.driver_id));
    const companyId = text(driver?.company_id);
    const expiryDate = nullableText(document.expiry_date);
    output.push({
      id: text(document.id),
      document_family: 'driver',
      entity_type: 'driver',
      entity_name: driverIdentityLabel(driver ?? {}),
      company_name: companyId ? companyNameById.get(companyId) ?? 'Unknown Company' : 'Independent',
      doc_type: text(document.doc_type, 'Document'),
      status: text(document.status, 'pending'),
      expiry_date: expiryDate,
      issued_date: nullableText(document.issued_date),
      created_at: text(document.created_at),
      is_expired: Boolean(expiryDate && expiryDate < today),
      file_available: Boolean(nullableText(document.file_path)),
    });
  }

  for (const document of vehicleDocuments) {
    const vehicle = vehicleById.get(text(document.vehicle_id));
    const companyId = text(vehicle?.company_id);
    const expiryDate = nullableText(document.expiry_date);
    output.push({
      id: text(document.id),
      document_family: 'vehicle',
      entity_type: 'vehicle',
      entity_name: vehicleRegistrationLabel(vehicle ?? {}),
      company_name: companyId ? companyNameById.get(companyId) ?? 'Unknown Company' : 'Unknown Company',
      doc_type: text(document.doc_type, 'Document'),
      status: text(document.status, 'pending'),
      expiry_date: expiryDate,
      issued_date: nullableText(document.issued_date),
      created_at: text(document.created_at),
      is_expired: Boolean(expiryDate && expiryDate < today),
      file_available: Boolean(nullableText(document.file_path)),
    });
  }

  for (const document of companyDocuments) {
    const companyId = text(document.company_id);
    const expiryDate = nullableText(document.expiry_date);
    const companyName = companyId ? companyNameById.get(companyId) ?? 'Unknown Company' : 'Unknown Company';
    output.push({
      id: text(document.id),
      document_family: 'company',
      entity_type: 'company',
      entity_name: companyName,
      company_name: companyName,
      doc_type: text(document.doc_type, 'Document'),
      status: text(document.status, 'pending'),
      expiry_date: expiryDate,
      issued_date: nullableText(document.issued_date),
      created_at: text(document.created_at),
      is_expired: Boolean(expiryDate && expiryDate < today),
      file_available: Boolean(nullableText(document.file_path)),
    });
  }

  for (const document of identityDocuments) {
    const application = applicationById.get(text(document.onboarding_application_id));
    const payload = objectValue(application?.payload);
    const companyId = text(application?.company_id);
    const accountType = text(application?.account_type);
    const expiryDate = nullableText(document.expiry_date);
    output.push({
      id: text(document.id),
      document_family: 'identity',
      entity_type: 'identity',
      entity_name:
        text(payload.full_name) ||
        text(payload.contact_person) ||
        text(application?.email, 'Unknown Applicant'),
      company_name: companyId
        ? companyNameById.get(companyId) ?? 'Unknown Company'
        : ['owner_driver', 'individual_driver'].includes(accountType)
          ? 'Independent / Owner Driver'
          : 'Not linked',
      doc_type: text(document.doc_type, 'Document'),
      status: text(document.verification_status, 'unverified'),
      expiry_date: expiryDate,
      issued_date: nullableText(document.issued_date),
      created_at: text(document.created_at),
      is_expired: Boolean(expiryDate && expiryDate < today),
      file_available: Boolean(nullableText(document.file_path)),
    });
  }

  output.sort((left, right) => right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id));
  const limitedRows = output.slice(0, limit);
  const counts = [driverResult.count, vehicleResult.count, companyResult.count, identityResult.count];
  const exactTotal = counts.every((count) => typeof count === 'number') ? counts.reduce<number>((sum, count) => sum + (count ?? 0), 0) : null;

  return respond(200, {
    rows: limitedRows,
    pagination: { page, limit, total: exactTotal, hasNextPage: exactTotal !== null && page * limit < exactTotal, hasPrevPage: page > 1 },
    summary: {
      total: limitedRows.length,
      approved: limitedRows.filter((row) => ['approved', 'verified'].includes(row.status)).length,
      pending: limitedRows.filter((row) => ['pending', 'under_review', 'unverified'].includes(row.status)).length,
      rejected: limitedRows.filter((row) => row.status === 'rejected').length,
      expired: limitedRows.filter((row) => row.is_expired).length,
      expiring_soon: limitedRows.filter((row) =>
        !row.is_expired &&
        row.expiry_date !== null &&
        row.expiry_date >= today &&
        row.expiry_date <= warningThreshold
      ).length,
      expiry_warning_days: expiryWarningDays,
    },
  });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return respond(503, { error: 'Server auth is not configured.' });
  }

  const owner = await verifyPlatformOwner(request);
  if (!owner) return respond(403, { error: 'Forbidden: platform owner role required.' });

  const parsed = viewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond(400, { error: 'Invalid document view request.' });

  const source = sourceFor(parsed.data.documentFamily);
  const { data, error } = await supabaseAdmin
    .from(source.table)
    .select('id, doc_type, file_path')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (error) return respond(500, { error: error.message });
  if (!data) return respond(404, { error: 'Document not found.' });

  const filePath = nullableText((data as DbRow).file_path);
  if (!filePath) return respond(409, { error: 'This document has no stored file.' });

  const storageObject = resolveStorageObject(filePath, source.bucket);
  if (!storageObject) {
    return respond(409, { error: 'Stored document path is not a supported private-storage object.' });
  }
  if (storageObject.bucket !== source.bucket) {
    return respond(409, { error: 'Stored document path does not match the expected document storage bucket.' });
  }

  const { data: signed, error: signedError } = await supabaseAdmin.storage
    .from(source.bucket)
    .createSignedUrl(storageObject.objectPath, 300);

  if (signedError || !signed?.signedUrl) {
    return respond(500, { error: signedError?.message ?? 'Failed to create secure document link.' });
  }

  const { error: auditError } = await supabaseAdmin.from('owner_audit_log').insert({
    actor_user_id: owner.id,
    target_type: auditTargetTypeFor(parsed.data.documentFamily),
    target_id: parsed.data.id,
    target_name: auditTargetNameFor(parsed.data.documentFamily, (data as DbRow).doc_type, parsed.data.id),
    target_company_id: null,
    action_type: 'document_viewed',
    old_status: '',
    new_status: '',
    reason: `Platform owner opened ${parsed.data.documentFamily} document ${parsed.data.id}.`,
    metadata: {
      document_id: parsed.data.id,
      document_family: parsed.data.documentFamily,
      target_type: auditTargetTypeFor(parsed.data.documentFamily),
    },
  });
  if (auditError) return respond(500, { error: auditError.message });

  return respond(200, { url: signed.signedUrl, expiresInSeconds: 300 });
}

export async function PATCH(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    return respond(503, { error: 'Server auth is not configured.' });
  }

  const owner = await verifyPlatformOwner(request);
  if (!owner) return respond(403, { error: 'Forbidden: platform owner role required.' });

  const documentReviewEnabled = await getFeatureFlag(supabaseAdmin, 'document_review');
  if (!documentReviewEnabled) {
    return respond(503, { error: 'Document review is currently disabled via feature flags.' });
  }

  const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond(400, { error: 'Invalid document review request.' });

  if (parsed.data.action === 'request_update') {
    const reason = parsed.data.reason?.trim() ?? '';
    if (!reason) return respond(400, { error: 'A reason is required when requesting a document update.' });

    const { data: requestResult, error: requestError } = await supabaseAdmin.rpc(
      'owner_request_compliance_document_update',
      {
        p_actor_user_id: owner.id,
        p_document_family: parsed.data.documentFamily,
        p_document_id: parsed.data.id,
        p_reason: reason,
      },
    );

    if (requestError) {
      if (requestError.code === 'P0002') return respond(404, { error: 'Document not found.' });
      if (requestError.code === '23514') return respond(422, { error: requestError.message });
      return respond(500, { error: requestError.message });
    }

    const requestRow = Array.isArray(requestResult)
      ? (requestResult[0] as DbRow | undefined)
      : (requestResult as DbRow | null);

    if (!requestRow || requestRow.document_id !== parsed.data.id || requestRow.new_status !== 'rejected' || typeof requestRow.notification_count !== 'number' || !Number.isInteger(requestRow.notification_count) || requestRow.notification_count < 0) {
      return respond(500, { error: 'Document update result could not be verified. Refresh the record before retrying.' });
    }

    return respond(200, {
      document: requestRow,
      documentFamily: parsed.data.documentFamily,
      status: text(requestRow?.new_status, 'rejected'),
      updateRequested: true,
      notificationCount: Number(requestRow?.notification_count ?? 0),
    });
  }

  const { data: result, error: reviewError } = await supabaseAdmin.rpc('owner_review_compliance_document', {
    p_actor_user_id: owner.id,
    p_document_family: parsed.data.documentFamily,
    p_document_id: parsed.data.id,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason?.trim() || null,
  });

  if (reviewError) {
    if (reviewError.code === 'P0002') return respond(404, { error: 'Document not found.' });
    if (reviewError.code === '23505') return respond(409, { error: reviewError.message });
    if (reviewError.code === '23514') return respond(422, { error: reviewError.message });
    return respond(500, { error: reviewError.message });
  }

  const row = Array.isArray(result) ? (result[0] as DbRow | undefined) : (result as DbRow | null);
  const source = sourceFor(parsed.data.documentFamily);
  const expectedStatus = parsed.data.action === 'approve' ? source.approvedStatus : source.rejectedStatus;
  if (!row || row.document_id !== parsed.data.id || row.new_status !== expectedStatus) {
    return respond(500, { error: 'Document review result could not be verified. Refresh the record before retrying.' });
  }
  const nextStatus = expectedStatus;

  return respond(200, {
    document: row ?? null,
    documentFamily: parsed.data.documentFamily,
    status: nextStatus,
  });
}

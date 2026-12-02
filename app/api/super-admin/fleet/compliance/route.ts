import { loadDriverComplianceEvidence, readRelatedRows } from './driverEvidence';
import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { verifyPlatformOwner } from '../../_lib/verifyPlatformOwner';
import { readDocumentWindow } from '../../compliance/documents/readDocumentWindow';
import { driverIdentityLabel, vehicleRegistrationLabel } from '../../../../super-admin/_lib/fleetIdentity';
import { summariseFleetEvidence, type FleetEvidence } from '../../../../super-admin/_lib/fleetComplianceEvidence';

type Resource = { id: string; company_id: string | null; user_id?: string | null; driver_type?: string | null; display_name?: string; full_name?: string; name?: string; email?: string; registration?: string; reg_plate?: string; reg?: string };

type Evidence = FleetEvidence & { driver_id?: string; vehicle_id?: string; onboarding_application_id?: string };
const respond = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return respond(503, { error: 'Server auth is not configured.' });
  if (!await verifyPlatformOwner(request)) return respond(403, { error: 'Forbidden: active Platform Owner required.' });
  const params = request.nextUrl.searchParams;
  const resource = params.get('resource') ?? 'driver';
  const page = Number(params.get('page') ?? '1');
  const limit = Number(params.get('limit') ?? '25');
  if (!['driver', 'vehicle'].includes(resource) || !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(page * limit)) return respond(400, { error: 'Invalid resource or pagination.' });
  try {
    const db = supabaseAdmin;
    const offset = (page - 1) * limit;
    const resources = await readDocumentWindow<Resource>(async (from, to) => { const result = await db.from(resource === 'driver' ? 'drivers' : 'vehicles')
      .select(resource === 'driver' ? 'id, user_id, company_id, driver_type, display_name, full_name, name, email' : '*', { count: 'exact' })
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to); return { ...result, data: result.data as unknown as Resource[] | null }; }, offset, offset + limit - 1);
    if (resources.error) throw new Error(resources.error.message);
    const ids = resources.data.map(row => row.id);
    const companyIds = [...new Set(resources.data.map(row => row.company_id).filter((id): id is string => Boolean(id)))];
    const [companies, documents, driverEvidence] = await Promise.all([
      readRelatedRows<{ id: string; name: string }>(db, 'companies', 'id, name', 'id', companyIds),
      resource === 'vehicle' ? readRelatedRows<Evidence>(db, 'vehicle_documents', 'id, vehicle_id, status, expiry_date, file_path', 'vehicle_id', ids) : Promise.resolve([]),
      resource === 'driver' ? loadDriverComplianceEvidence(db, resources.data) : Promise.resolve(new Map()),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    return respond(200, {
      rows: resources.data.map(row => {
        const metadata = resource === 'driver' ? driverEvidence.get(row.id) : { evidence: summariseFleetEvidence(documents.filter(doc => doc.vehicle_id === row.id), today), identity_evidence: 0, assessment: 'not_assessed', driver_assessment: null };
        return { id: row.id, resource, name: resource === 'driver' ? driverIdentityLabel(row) : vehicleRegistrationLabel(row), company_id: row.company_id, company_name: companies.find(company => company.id === row.company_id)?.name ?? 'Unknown company', ...metadata };
      }),
      pagination: { page, limit, total: resources.count, totalPages: Math.ceil((resources.count ?? 0) / limit), hasNextPage: page * limit < (resources.count ?? 0), hasPrevPage: page > 1 },
      capabilities: { fullComplianceAssessment: false },
    });
  } catch {
    return respond(500, { error: 'Fleet compliance evidence could not be loaded completely. Refresh the register.' });
  }
}
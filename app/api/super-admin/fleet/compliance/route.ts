import { readDriverComplianceAssessment, type DriverComplianceAssessment } from './driverAssessment';
import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../../../_lib/supabaseAdmin';
import { verifyPlatformOwner } from '../../_lib/verifyPlatformOwner';
import { readDocumentWindow } from '../../compliance/documents/readDocumentWindow';
import { driverIdentityLabel, vehicleRegistrationLabel } from '../../../../super-admin/_lib/fleetIdentity';
import { summariseFleetEvidence, type FleetEvidence } from '../../../../super-admin/_lib/fleetComplianceEvidence';

type Resource = { id: string; company_id: string | null; user_id?: string | null; driver_type?: string | null; display_name?: string; full_name?: string; name?: string; email?: string; registration?: string; reg_plate?: string; reg?: string };
type Application = { id: string; user_id: string; company_id: string | null; account_type: string };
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
    const userIds = [...new Set(resources.data.map(row => row.user_id).filter((id): id is string => Boolean(id)))];
    const readAll = async <T,>(table: string, columns: string, column: string, values: string[]) => {
      if (!values.length) return [] as T[];
      const first = await readDocumentWindow<T>(async (from, to) => { const result = await db.from(table).select(columns, { count: 'exact' }).in(column, values).order('id', { ascending: true }).range(from, to); return { ...result, data: result.data as unknown as T[] | null }; }, 0, 499);
      if (first.error) throw new Error(first.error.message);
      if ((first.count ?? 0) <= 500) return first.data;
      const rest = await readDocumentWindow<T>(async (from, to) => { const result = await db.from(table).select(columns, { count: 'exact' }).in(column, values).order('id', { ascending: true }).range(from, to); return { ...result, data: result.data as unknown as T[] | null }; }, 500, first.count! - 1);
      if (rest.error || rest.count !== first.count) throw new Error(rest.error?.message ?? 'Evidence changed. Refresh the register.');
      return [...first.data, ...rest.data];
    };
    const [companies, documents, applications] = await Promise.all([
      readAll<{ id: string; name: string }>('companies', 'id, name', 'id', companyIds),
      readAll<Evidence>(resource === 'driver' ? 'driver_documents' : 'vehicle_documents', `id, ${resource}_id, status, expiry_date, file_path`, `${resource}_id`, ids),
      resource === 'driver' ? readAll<Application & { created_at: string }>('onboarding_applications', 'id, user_id, company_id, account_type, created_at', 'user_id', userIds) : Promise.resolve([]),
    ]);
    const selectedApps = new Map<string, Application>();
    for (const row of resources.data) {
      const application = applications.filter(app => app.user_id === row.user_id && app.company_id === row.company_id && (row.driver_type === 'owner_driver' ? app.account_type === 'owner_driver' : row.driver_type === 'company_driver' && ['individual_driver', 'company_driver'].includes(app.account_type)))
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0];
      if (application) selectedApps.set(row.id, application);
    }
    const identity = await readAll<Evidence>('driver_identity_documents', 'id, onboarding_application_id, verification_status, expiry_date, file_path', 'onboarding_application_id', [...new Set([...selectedApps.values()].map(app => app.id))]);
    const assessments = new Map<string, DriverComplianceAssessment>();
    if (resource === 'driver') {
      // Bound concurrent backend checks; never fan out over the global fleet.
      for (let offset = 0; offset < resources.data.length; offset += 4) {
        await Promise.all(resources.data.slice(offset, offset + 4).map(async row => {
          const result = await readDriverComplianceAssessment((name, parameters) => db.rpc(name, parameters), row.id, selectedApps.get(row.id)?.id ?? null);
          assessments.set(row.id, result);
        }));
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    return respond(200, {
      rows: resources.data.map(row => {
        const legacy = documents.filter(doc => (resource === 'driver' ? doc.driver_id : doc.vehicle_id) === row.id);
        const app = selectedApps.get(row.id);
        const canonical = app ? identity.filter(doc => doc.onboarding_application_id === app.id) : [];
        return { id: row.id, resource, name: resource === 'driver' ? driverIdentityLabel(row) : vehicleRegistrationLabel(row), company_id: row.company_id, company_name: companies.find(company => company.id === row.company_id)?.name ?? 'Unknown company', evidence: summariseFleetEvidence([...legacy, ...canonical], today), identity_evidence: canonical.length, assessment: 'not_assessed', driver_assessment: assessments.get(row.id) ?? null };
      }),
      pagination: { page, limit, total: resources.count, totalPages: Math.ceil((resources.count ?? 0) / limit), hasNextPage: page * limit < (resources.count ?? 0), hasPrevPage: page > 1 },
      capabilities: { fullComplianceAssessment: false },
    });
  } catch {
    return respond(500, { error: 'Fleet compliance evidence could not be loaded completely. Refresh the register.' });
  }
}
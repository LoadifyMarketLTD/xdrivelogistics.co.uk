import type { SupabaseClient } from '@supabase/supabase-js';
import { readCompleteDocumentSet } from '../../compliance/documents/readDocumentWindow';
import { summariseFleetEvidence, type FleetEvidence } from '../../../../super-admin/_lib/fleetComplianceEvidence';
import { readDriverComplianceAssessment, type DriverComplianceAssessment } from './driverAssessment';

export type DriverComplianceIdentity = { id: string; company_id: string | null; user_id?: string | null; driver_type?: string | null };
type Application = { id: string; user_id: string; company_id: string | null; account_type: string; created_at: string };
type Evidence = FleetEvidence & { driver_id?: string; onboarding_application_id?: string };
export type DriverComplianceEvidence = { evidence: ReturnType<typeof summariseFleetEvidence>; identity_evidence: number; assessment: 'not_assessed'; driver_assessment: DriverComplianceAssessment };

export async function readRelatedRows<T>(db: Pick<SupabaseClient, 'from'>, table: string, columns: string, column: string, values: string[]): Promise<T[]> {
  if (!values.length) return [];
  const result = await readCompleteDocumentSet<T>(async (from, to) => {
    const response = await db.from(table).select(columns, { count: 'exact' }).in(column, [...new Set(values)]).order('id', { ascending: true }).range(from, to);
    return { ...response, data: response.data as unknown as T[] | null };
  });
  if (result.error) throw new Error(result.error.message);
  return result.data ?? [];
}

/** One page-scoped source of driver evidence and existing backend authority for both registers. */
export async function loadDriverComplianceEvidence(db: Pick<SupabaseClient, 'from' | 'rpc'>, drivers: DriverComplianceIdentity[]): Promise<Map<string, DriverComplianceEvidence>> {
  if (drivers.length > 50) throw new Error('Driver compliance checks are limited to 50 resources per page.');
  const result = new Map<string, DriverComplianceEvidence>();
  if (!drivers.length) return result;
  const userIds = [...new Set(drivers.map(row => row.user_id).filter((id): id is string => Boolean(id)))];
  const [documents, applications] = await Promise.all([
    readRelatedRows<Evidence>(db, 'driver_documents', 'id, driver_id, status, expiry_date, file_path', 'driver_id', drivers.map(row => row.id)),
    readRelatedRows<Application>(db, 'onboarding_applications', 'id, user_id, company_id, account_type, created_at', 'user_id', userIds),
  ]);
  const selectedApps = new Map<string, Application>();
  for (const row of drivers) {
    const application = applications.filter(app => app.user_id === row.user_id && app.company_id === row.company_id && (row.driver_type === 'owner_driver' ? app.account_type === 'owner_driver' : row.driver_type === 'company_driver' && ['individual_driver', 'company_driver'].includes(app.account_type)))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0];
    if (application) selectedApps.set(row.id, application);
  }
  const identity = await readRelatedRows<Evidence>(db, 'driver_identity_documents', 'id, onboarding_application_id, verification_status, expiry_date, file_path', 'onboarding_application_id', [...new Set([...selectedApps.values()].map(app => app.id))]);
  const today = new Date().toISOString().slice(0, 10);
  for (let offset = 0; offset < drivers.length; offset += 4) {
    await Promise.all(drivers.slice(offset, offset + 4).map(async row => {
      const app = selectedApps.get(row.id);
      const canonical = app ? identity.filter(doc => doc.onboarding_application_id === app.id) : [];
      const legacy = documents.filter(doc => doc.driver_id === row.id);
      result.set(row.id, { evidence: summariseFleetEvidence([...legacy, ...canonical], today), identity_evidence: canonical.length, assessment: 'not_assessed', driver_assessment: await readDriverComplianceAssessment((name, parameters) => db.rpc(name, parameters), row.id, app?.id ?? null) });
    }));
  }
  return result;
}
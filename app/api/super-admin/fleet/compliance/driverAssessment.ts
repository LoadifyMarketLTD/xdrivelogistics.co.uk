type RpcResult = { data: unknown; error: unknown };
type Rpc = (name: string, parameters: Record<string, string>) => PromiseLike<RpcResult>;
type MissingRequirement = { document_family: string; doc_type: string; reason: string };
export type DriverComplianceAssessment = {
  personalRequirements: { state: 'reported' | 'unavailable' | 'no_matching_dossier'; missing: MissingRequirement[] };
  operationalEligibility: { state: 'eligible' | 'blocked' | 'unavailable'; blockers: string[]; vehicleId: string | null };
};
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Read existing backend decisions; never derive operational authority from evidence counts. */
export async function readDriverComplianceAssessment(rpc: Rpc, driverId: string, applicationId: string | null): Promise<DriverComplianceAssessment> {
  const unavailable: DriverComplianceAssessment = { personalRequirements: { state: applicationId ? 'unavailable' : 'no_matching_dossier', missing: [] }, operationalEligibility: { state: 'unavailable', blockers: [], vehicleId: null } };
  const settle = async (name: string, parameters: Record<string, string>) => { try { return await rpc(name, parameters); } catch { return { data: null, error: true }; } };
  const [eligibility, requirements] = await Promise.all([
    settle('driver_operational_eligibility', { p_driver_id: driverId }),
    applicationId ? settle('get_missing_onboarding_documents', { p_application_id: applicationId }) : Promise.resolve({ data: null, error: true }),
  ]);
  const row = Array.isArray(eligibility.data) && eligibility.data.length === 1 ? eligibility.data[0] : null;
  if (!eligibility.error && object(row) && typeof row.eligible === 'boolean' && Array.isArray(row.blockers) && row.blockers.every(value => typeof value === 'string') && (row.vehicle_id === null || typeof row.vehicle_id === 'string') && (!row.eligible || (row.blockers.length === 0 && Boolean(row.vehicle_id)))) {
    unavailable.operationalEligibility = { state: row.eligible ? 'eligible' : 'blocked', blockers: row.blockers as string[], vehicleId: row.vehicle_id as string | null };
  }
  if (applicationId && !requirements.error && Array.isArray(requirements.data) && requirements.data.every(value => object(value) && typeof value.document_family === 'string' && typeof value.doc_type === 'string' && typeof value.reason === 'string')) {
    unavailable.personalRequirements = { state: 'reported', missing: (requirements.data as MissingRequirement[]).filter(value => ['identity', 'driver'].includes(value.document_family)) };
  }
  return unavailable;
}
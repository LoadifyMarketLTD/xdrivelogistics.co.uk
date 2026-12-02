import { driverRestrictionLabel } from '../app/super-admin/_lib/driverRestrictionLabels';
import { describe, expect, it, vi } from 'vitest';
import { readDriverComplianceAssessment } from '../app/api/super-admin/fleet/compliance/driverAssessment';
describe('Backend driver compliance authority', () => {
  it('presents backend restrictions commercially without exposing unknown technical codes', () => {
    expect(driverRestrictionLabel('vehicle_document_missing_or_invalid:insurance')).toBe('Assigned vehicle motor insurance requires review');
    expect(driverRestrictionLabel('unexpected_internal_code')).toBe('Additional backend restriction requires review');
  });
  it('keeps personal requirements separate from company requirements and operational blockers', async () => {
    const rpc = vi.fn(async (name: string) => ({ error: null, data: name === 'driver_operational_eligibility' ? [{ eligible: false, vehicle_id: null, blockers: ['driver_company_not_active'] }] : [{ document_family: 'identity', doc_type: 'driving_licence', reason: 'Missing verified document' }, { document_family: 'company', doc_type: 'public_liability', reason: 'Missing company evidence' }] }));
    const result = await readDriverComplianceAssessment(rpc, 'driver', 'matching-app');
    expect(result.personalRequirements.state).toBe('reported'); expect(result.personalRequirements.missing.map(row => row.doc_type)).toEqual(['driving_licence']); expect(result.operationalEligibility.state).toBe('blocked');
  });
  it('does not invent eligibility or satisfied requirements when backend checks fail', async () => {
    const result = await readDriverComplianceAssessment(async () => { throw Error('Unavailable'); }, 'driver', 'app');
    expect(result.personalRequirements.state).toBe('unavailable'); expect(result.operationalEligibility.state).toBe('unavailable');
  });
  it('never calls the requirement evaluator without a matching dossier', async () => {
    const rpc = vi.fn(async () => ({ error: null, data: [{ eligible: false, vehicle_id: null, blockers: ['driver_onboarding_not_approved'] }] }));
    const result = await readDriverComplianceAssessment(rpc, 'driver', null);
    expect(rpc).toHaveBeenCalledTimes(1); expect(result.personalRequirements.state).toBe('no_matching_dossier');
  });
  it('refuses malformed or contradictory backend success rather than showing green', async () => {
    const result = await readDriverComplianceAssessment(async () => ({ error: null, data: [{ eligible: true, vehicle_id: 'vehicle', blockers: ['blocked'] }] }), 'driver', 'app');
    expect(result.operationalEligibility.state).toBe('unavailable'); expect(result.personalRequirements.state).toBe('unavailable');
  });
  it('accepts explicit eligible backend authority with a selected vehicle and no blockers', async () => {
    const result = await readDriverComplianceAssessment(async name => ({ error: null, data: name === 'driver_operational_eligibility' ? [{ eligible: true, vehicle_id: 'vehicle', blockers: [] }] : [] }), 'driver', 'app');
    expect(result.operationalEligibility.state).toBe('eligible'); expect(result.personalRequirements).toEqual({ state: 'reported', missing: [] });
  });
});
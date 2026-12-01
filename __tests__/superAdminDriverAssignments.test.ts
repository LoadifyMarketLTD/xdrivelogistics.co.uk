import { describe, expect, it } from 'vitest';
import { assignmentsForDriver, readDriverAssignments } from '../app/api/super-admin/users/driverAssignments';

describe('Canonical driver assignments', () => {
  it('reads assignments beyond a source row cap without truncation', async () => {
    const source = Array.from({ length: 1003 }, (_, index) => ({ id: `vehicle-${index}`, assigned_driver_id: 'driver-1', company_id: 'company-1' }));
    const ranges: number[] = [];
    const result = await readDriverAssignments(async (from, to) => { ranges.push(from); return { data: source.slice(from, to + 1), count: source.length, error: null }; });
    expect(result).toHaveLength(1003);
    expect(ranges).toEqual([0, 500, 1000]);
  });
  it('does not merge duplicate registrations or infer a different driver assignment', () => {
    const vehicles = [
      { id: 'vehicle-1', assigned_driver_id: 'driver-1', company_id: 'company-1', registration: 'KN71FDY' },
      { id: 'vehicle-2', assigned_driver_id: 'driver-1', company_id: 'company-2', registration: '', reg: 'kn71fdy' },
      { id: 'vehicle-3', assigned_driver_id: 'driver-2', company_id: 'company-1', registration: 'KN71FDY' },
    ];
    expect(assignmentsForDriver({ id: 'driver-1', company_id: 'company-1' }, vehicles)).toEqual([
      { id: 'vehicle-1', registration: 'KN71FDY', company_id: 'company-1', company_mismatch: false },
      { id: 'vehicle-2', registration: 'KN71FDY', company_id: 'company-2', company_mismatch: true },
    ]);
  });
  it('does not present source errors or incomplete counts as no assignment', async () => {
    await expect(readDriverAssignments(async () => ({ data: [], count: null, error: { message: '' } }))).rejects.toThrow('Vehicle assignments could not be loaded');
    await expect(readDriverAssignments(async () => ({ data: [], count: 1, error: null }))).rejects.toThrow('incomplete page');
    await expect(readDriverAssignments(async () => ({ data: [], count: null, error: null }))).rejects.toThrow('counts changed or are unavailable');
  });
  it('rejects a count change while reading multiple source pages', async () => {
    const source = Array.from({ length: 501 }, (_, index) => ({ id: `vehicle-${index}`, assigned_driver_id: 'driver-1', company_id: 'company-1' }));
    await expect(readDriverAssignments(async (from, to) => ({ data: source.slice(from, to + 1), count: from === 0 ? 501 : 502, error: null }))).rejects.toThrow('counts changed');
  });
});
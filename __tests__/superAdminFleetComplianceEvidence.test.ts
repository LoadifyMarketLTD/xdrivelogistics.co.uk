import { describe, expect, it } from 'vitest';
import { summariseFleetEvidence } from '../app/super-admin/_lib/fleetComplianceEvidence';

describe('Fleet evidence accounting', () => {
  it('does not produce compliance or readiness verdicts from no evidence', () => {
    expect(summariseFleetEvidence([], '2026-12-02')).toEqual({ total: 0, verifiedCurrent: 0, expired: 0, pending: 0, rejected: 0, unavailable: 0 });
  });
  it('keeps canonical verification and historical approval statuses distinct from expiry', () => {
    expect(summariseFleetEvidence([
      { verification_status: 'verified', status: 'pending', file_path: 'controlled', expiry_date: '2026-12-02' },
      { status: 'approved', file_path: 'controlled', expiry_date: '2026-12-01' },
      { verification_status: 'under_review' },
      { status: 'rejected' },
    ], '2026-12-02')).toEqual({ total: 4, verifiedCurrent: 1, expired: 1, pending: 1, rejected: 1, unavailable: 0 });
  });
  it('never counts an approved row without accessible evidence or valid expiry format as verified current', () => {
    const result = summariseFleetEvidence([
      { status: 'approved', file_path: null },
      { status: 'approved', file_path: 'controlled', expiry_date: 'invalid' },
      { status: 'unknown', file_path: 'controlled' },
    ], '2026-12-02');
    expect(result.verifiedCurrent).toBe(0); expect(result.unavailable).toBe(3);
  });
});
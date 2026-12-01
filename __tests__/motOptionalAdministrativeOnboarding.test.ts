import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const page = readFileSync('app/admin/documents/page.tsx','utf8');
const upload = readFileSync('app/api/admin/documents/route.ts','utf8');
describe('MOT evidence optional for administrative onboarding', () => {
  it('lists MOT as optional and keeps motor insurance required', () => {
    expect(page).toContain("{ value: 'mot', label: 'MOT', required: false }");
    expect(page).toContain("{ value: 'insurance', label: 'Motor Insurance (Hire & Reward where applicable)', required: true }");
    expect(page).toContain('MOT evidence is optional when creating or managing a Driver or Vehicle.');
    expect(page).not.toContain('current MOT + Vehicle Insurance must be approved before the Driver becomes operationally ready.');
  });
  it('retains date validation and pending review when an MOT certificate is actually submitted', () => {
    expect(upload).toContain("['mot', 'insurance'].includes(docType) && !expiryDate");
    expect(upload).toContain("status: 'pending'");
    expect(upload).toContain("documents.company.manage");
  });
});
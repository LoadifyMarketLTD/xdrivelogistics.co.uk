import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayValue, formatRecordedDate, eligibilityCheckRows, securitySignalLabel, shouldShowFieldCopy } from '../app/super-admin/_lib/inspectorPresentation';

describe('Entity 360 common presentation', () => {
  it('formats equipment without fabricating equipment from unknown source values', () => {
    expect(displayValue({ key:'equipment', value:'["tail_lift","pump_truck"]' })).toBe('Tail Lift, Pump Truck');
    expect(displayValue({ key:'equipment', value:'[]' })).toBe('No equipment recorded');
    expect(displayValue({ key:'equipment', value:'{"custom":true}' })).toBe('{"custom":true}');
  });
  it('formats only recognised status and category fields', () => {
    expect(displayValue({key:'vehicle_type',value:'van_large'})).toBe('Van Large');
    expect(displayValue({key:'company_type',value:'sole_trader'})).toBe('Sole Trader');
    expect(displayValue({key:'reference',value:'XD_001'})).toBe('XD_001');
  });
  it('uses a recorded currency, without inventing one', () => {
    expect(displayValue({key:'amount',value:'15'},'GBP')).toBe('£15.00');
    expect(displayValue({key:'net',value:'12.5'},'GBP')).toBe('£12.50');
    expect(displayValue({key:'amount',value:'15'})).toBe('15');
    expect(displayValue({key:'vat_rate',value:'0'},'GBP')).toBe('0');
  });
  it('formats secondary dossier progress and workflow labels',()=>{
    expect(displayValue({key:'completion',value:'100'})).toBe('100%');
    expect(displayValue({key:'completion',value:'0'})).toBe('0%');
    expect(displayValue({key:'step',value:'workspace_unlocked'})).toBe('Workspace Unlocked');
    expect(displayValue({key:'settlement_method',value:'bank_transfer'})).toBe('Bank Transfer');
    expect(displayValue({key:'completion',value:'—'})).toBe('Not recorded');
  });
  it('normalises GMT and BST without changing the recorded instant', () => {
    expect(formatRecordedDate('2026-12-02T20:30:00Z')).toMatch(/20:30 GMT/);
    expect(formatRecordedDate('2026-08-30T14:30:00Z')).toMatch(/15:30 BST/);
    expect(formatRecordedDate('2026-12-02')).toBe('02 Dec 2026');
    expect(formatRecordedDate(null)).toBe('Not recorded');
  });
  it('preserves missing evidence, read-only permission and all domain sections', () => {
    const page=readFileSync('app/super-admin/inspect/[entityType]/[entityId]/page.tsx','utf8');
    const panel=readFileSync('app/super-admin/_components/control-plane/Company360Panel.tsx','utf8');
    expect(page).toContain("allowedRoles={['owner']}");
    expect(page).toContain('Source unavailable.');
    expect(page).toContain('section.unavailableReason');
    expect(page).toContain('READ ONLY');
    expect(page).not.toContain('<details');
    expect(panel).not.toContain('<details');
    expect(panel).toContain('Company 360 coverage incomplete.');
    for(let n=1;n<=11;n++)expect(panel).toContain('<Domain title="'+n+'. ');
  });
  it('renders secure-load signals in plain English without losing unknown codes',()=>{
    expect(displayValue({key:'review_signals',value:'direct_delivery, pod_required, execution_tracking_not_present'})).toBe('Direct Delivery · Proof of Delivery Required · Tracking Evidence Missing');
    expect(displayValue({key:'secure_state',value:'awaiting_assignment'})).toBe('Awaiting Assignment');
    expect(securitySignalLabel('vehicle_document_missing_or_invalid:mot')).toBe('Vehicle document missing or invalid: MOT');
    expect(securitySignalLabel('future_unknown_signal')).toBe('future_unknown_signal');
    expect(displayValue({key:'cargo_value',value:'1200'})).toBe('£1,200.00');
    expect(displayValue({key:'job_vehicle',value:'test_vehicle_id'})).toBe('test_vehicle_id');
  });
  it('keeps recorded false, unavailable and unknown checks distinct',()=>{
    expect(eligibilityCheckRows('{"accountActive":false,"appAccess":true,"identityVerified":null,"newCheck":"pending"}')).toEqual([
      {key:'accountActive',label:'Account active',value:'No'},
      {key:'appAccess',label:'Application access',value:'Enabled'},
      {key:'identityVerified',label:'Identity verified',value:'Not recorded'},
      {key:'newCheck',label:'newCheck',value:'pending'},
    ]);
    expect(eligibilityCheckRows('—')).toBeNull();
    expect(eligibilityCheckRows('[]')).toBeNull();
    expect(eligibilityCheckRows('{}')).toEqual([]);
  });
});

describe('Dossier copy affordances',()=>{
  it('keeps exact references and numeric identity fields copyable',()=>{
    for(const key of ['reference','invoice_number','customer_ref','job_vehicle_id','company_number','phone','postcode'])expect(shouldShowFieldCopy({key,value:'12345',copyValue:'12345'})).toBe(true);
  });
  it('removes redundant controls without removing the recorded value',()=>{
    for(const [key,value,copyValue] of [['required','Yes','true'],['photos','0','0'],['amount','15','15'],['status','delivered','delivered'],['eligibility_checks','{}','{}']])expect(shouldShowFieldCopy({key,value,copyValue})).toBe(false);
    expect(shouldShowFieldCopy({key:'notes',value:'Call before arrival',copyValue:'Call before arrival'})).toBe(true);
    expect(shouldShowFieldCopy({key:'reference',value:'—',copyValue:null})).toBe(false);
    expect(displayValue({key:'job_status',value:'delivered'})).toBe('Delivered');
    expect(displayValue({key:'state',value:'sent'})).toBe('Sent');
  });
});

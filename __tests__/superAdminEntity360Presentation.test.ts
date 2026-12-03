import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayValue, formatRecordedDate } from '../app/super-admin/_lib/inspectorPresentation';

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
});

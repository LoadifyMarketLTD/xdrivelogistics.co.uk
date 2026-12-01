import { describe, expect, it } from 'vitest';
import { documentLabel, insuranceDocumentFilter } from '../app/super-admin/_lib/documentLabels';

describe('Super Admin document presentation and insurance classification', () => {
  it('keeps goods in transit separate from motor insurance and MOT', () => {
    expect(documentLabel('goods_in_transit', 'vehicle')).toBe('Goods in Transit & Liability Insurance');
    expect(documentLabel('insurance', 'vehicle')).toBe('Motor Insurance');
    expect(documentLabel('mot', 'vehicle')).toBe('MOT');
    expect(insuranceDocumentFilter).toContain('doc_type.eq.goods_in_transit');
    expect(insuranceDocumentFilter).not.toMatch(/doc_type\.eq\.(mot|goods_vehicle_test)/);
  });
  it('does not infer the coverage of an unclassified legacy policy', () => {
    expect(documentLabel('Insurance', 'driver')).toBe('Insurance (category not specified)');
    expect(documentLabel('public_liability')).toBe('Public Liability');
    expect(documentLabel('motor_fleet_insurance')).toBe('Motor Fleet Insurance');
  });
  it('preserves historical test classifications instead of relabelling them as insurance', () => {
    const stored = 'goods_vehicle_test';
    expect(documentLabel(stored)).toBe('Goods Vehicle Test (historical classification)');
    expect(stored).toBe('goods_vehicle_test');
  });
});
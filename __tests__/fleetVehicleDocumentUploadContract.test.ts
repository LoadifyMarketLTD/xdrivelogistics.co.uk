import fs from 'node:fs';
import { describe, it, expect } from 'vitest';

const page = fs.readFileSync('app/admin/documents/page.tsx', 'utf8');
const route = fs.readFileSync('app/api/admin/documents/route.ts', 'utf8');

describe('Fleet vehicle document upload contract', () => {
  it('keeps the upload API and form aligned, excluding the retired goods vehicle test category', () => {
    const options = page.match(/const VEHICLE_DOC_TYPES = \[([\s\S]*?)\] as const;/)?.[1] ?? '';
    const allowed = route.match(/const VEHICLE_DOC_TYPES = new Set\(\[([\s\S]*?)\]\);/)?.[1] ?? '';
    const uiTypes = Array.from(options.matchAll(/value: '([^']+)'/g), m => m[1]);
    const apiTypes = Array.from(allowed.matchAll(/'([^']+)'/g), m => m[1]);
    expect(uiTypes).toEqual(['mot', 'insurance', 'goods_in_transit', 'road_tax', 'operator_licence', 'other']);
    expect(apiTypes).toEqual(uiTypes);
    expect(route).toContain('if (!VEHICLE_DOC_TYPES.has(docType)) return json(400');
  });
  it('preserves the historical label and separate cargo and motor insurance options', () => {
    expect(page).toContain("value === 'goods_vehicle_test') return 'Goods Vehicle Roadworthiness Certificate'");
    expect(page).toContain("value: 'insurance', label: 'Motor Insurance (Hire & Reward where applicable)'");
    expect(page).toContain("value: 'goods_in_transit', label: 'Goods in Transit & Liability Insurance'");
  });
});

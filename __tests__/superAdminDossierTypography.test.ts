import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const shared=readFileSync('app/super-admin/_components/SuperAdminEnterprisePrimitives.tsx','utf8');
const table=readFileSync('app/components/workspace/hercules/original/components/ui/table.tsx','utf8');
const link=readFileSync('app/super-admin/_components/control-plane/PlatformEntityLink.tsx','utf8');
const company=readFileSync('app/super-admin/_components/control-plane/Company360Panel.tsx','utf8');
const finance=readFileSync('app/super-admin/finance/revenue/page.tsx','utf8');
describe('XD-TYPO-003 dossier and reporting semantics',()=>{
 it('separates descriptive values from numerical indicators',()=>{
  const driver=readFileSync('app/super-admin/inspect/[entityType]/[entityId]/InspectorClient.tsx','utf8');
  expect(shared).toContain('data-value-kind={valueKind}');
  expect(shared).toContain('valueKind === "text" ? "text-base');
  expect(company).toContain("typeof value === 'number' ? 'count' : 'text'");
  for(const source of [company,driver]){
   expect(source).toContain('<SuperAdminMetricGrid>');
   expect(source).toContain('<SuperAdminMetricCard');
   expect(source).toContain('<SuperAdminSectionCard');
  }
  expect(company).not.toContain('inspector.module.css');
  expect(driver).not.toContain('inspector.module.css');
 });
 it('retains full width registers and accessible inspection controls',()=>{
  expect(table).toContain('w-full');
  expect(table).toContain('overflow-x-auto');
  expect(link).toContain('size:"lg"');
  expect(company).toContain('aria-pressed');
  expect(shared).toContain('<Table');
 });
 it('keeps financial values distinct from KPI counts and does not alter reporting authority',()=>{
  expect(finance).toContain("item.label === 'Outstanding' ? 24 : 32");
  expect(finance).toContain("item.label === 'Outstanding' ? \"32px\" : \"40px\"");
  expect(finance).toContain("fontVariantNumeric: 'tabular-nums'");
  expect(finance).toContain('/api/super-admin/finance?section=revenue');
  expect(finance).toContain('No monetary values were inferred');
 });
});
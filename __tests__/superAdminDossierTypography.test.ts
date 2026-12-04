import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const css=readFileSync('app/super-admin/inspect/[entityType]/[entityId]/inspector.module.css','utf8');
const company=readFileSync('app/super-admin/_components/control-plane/Company360Panel.tsx','utf8');
const finance=readFileSync('app/super-admin/finance/revenue/page.tsx','utf8');
describe('XD-TYPO-003 dossier and reporting semantics',()=>{
 it('separates descriptive values from numerical indicators',()=>{
  expect(css).toContain('.companyMetricValue[data-value-kind="numeric"] { font:var(--sa-type-display-kpi)');
  expect(css).toContain('.companyMetricValue { font:var(--sa-type-entity-title)');
  expect(company).toContain("typeof value === 'number' ? 'numeric' : 'text'");
  expect(css).toContain('.executive .executiveMetrics strong { font:var(--sa-type-entity-title)');
 });
 it('retains full width registers and accessible inspection controls',()=>{
  expect(css).toContain('.companyRegister table { width:100%;');
  expect(css).toContain('.companyRegister .companyInspect { min-height:44px;');
  expect(css).toMatch(/\.companyRegisterTabs > button \{[^}]*min-height:44px/);
  expect(css).toContain('font:var(--sa-type-table-body)');
 });
 it('keeps financial values distinct from KPI counts and does not alter reporting authority',()=>{
  expect(finance).toContain('var(--sa-type-financial-value)');
  expect(finance).toContain('var(--sa-type-display-kpi)');
  expect(finance).toContain("fontVariantNumeric: 'tabular-nums'");
  expect(finance).toContain('/api/super-admin/finance?section=revenue');
  expect(finance).toContain('No monetary values were inferred');
 });
});
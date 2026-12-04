import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
const action=readFileSync('app/super-admin/action-centre/actionCentre.module.css','utf8');
const search=readFileSync('app/super-admin/search/page.tsx','utf8');
const analytics=readFileSync('app/super-admin/analytics/page.tsx','utf8');
describe('XD-TYPO-003 Action Centre, Search and Analytics',()=>{
 it('binds the case centre to canonical semantic roles',()=>{
  const roles:Record<string,string>={title:'page-title',metricValue:'display-kpi',panelTitle:'section-title',caseTitle:'entity-title',fieldLabel:'form-label',fieldValue:'operational-value',actionTitle:'card-title',eventTime:'metadata',button:'primary-button',buttonSecondary:'secondary-button',badge:'status-badge'};
  for(const [selector,role] of Object.entries(roles)){
   const block=action.match(new RegExp('\\.'+selector+'\\{([^{}]*)\\}'))?.[1];
   expect(block,selector).toContain('font:var(--sa-type-'+role+')');
  }
  expect(action).toContain('.table th{');
  expect(action.match(/\.table th\{([^{}]*)\}/)?.[1]).toContain('font:var(--sa-type-table-header)');
  expect(action.match(/\.table td\{([^{}]*)\}/)?.[1]).toContain('font:var(--sa-type-table-body)');
  expect(action).toContain('min-height:44px');
  expect(action).toContain('overscroll-behavior-inline:contain');
 });
 it('removes small inline font declarations and obsolete weights from these three surfaces',()=>{
  for(const source of [action,search,analytics]){
   expect(source).not.toMatch(/(?:font-size|fontSize)\s*:\s*['"]?(?:[0-9]|1[01])(?:\.\d+)?px\b/i);
   expect(source).not.toMatch(/(?:font-weight|fontWeight)\s*:\s*(?:[89]\d\d|7[1-9]\d)\b/i);
  }
 });
 it('preserves the canonical protected data sources and loading states',()=>{
  expect(search).toContain("allowedRoles={['owner']}");
  expect(search).toContain('/api/super-admin/search?');
  expect(search).toContain('unavailableSources.map');
  expect(search).toContain('partialSources.map');
  expect(analytics).toContain("allowedRoles={['owner']}");
  expect(analytics).toContain('/api/super-admin/platform?section=analytics');
  expect(analytics).toContain('No KPI values were inferred');
  expect(analytics).toContain('generationRef');
 });
 it('allows analytics panels to wrap rather than shrinking operational text',()=>{
  expect(analytics).toContain('repeat(auto-fit, minmax(min(100%, 340px), 1fr))');
  expect(analytics).toContain("font: 'var(--sa-type-section-title)'");
  expect(search).toContain("font: 'var(--sa-type-entity-title)'");
 });
});
import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
const action=readFileSync('app/super-admin/action-centre/[caseId]/page.tsx','utf8');
const search=readFileSync('app/super-admin/search/page.tsx','utf8');
const analytics=readFileSync('app/super-admin/analytics/page.tsx','utf8');
describe('XD-TYPO-003 Action Centre, Search and Analytics',()=>{
 it('binds the case centre to canonical semantic roles',()=>{
  for(const name of ['PageContainer','PageHeader','Panel','StatusBadge','Button','Textarea']) expect(action).toContain('<'+name);
  expect(action).not.toContain('actionCentre.module.css');
  expect(action).toContain("allowedRoles={['owner']}");
  expect(action).toContain('Audit timeline');
  expect(action).toContain('const normalizedReason = reason.trim()');
  expect(action).toContain('action.requiresReason && normalizedReason.length < 5');
  expect(action).toContain('window.confirm');
  expect(action).toContain('readOnly');
  const a11y=readFileSync('app/components/workspace/hercules/original-workspace-accessibility.css','utf8');
  expect(a11y).toContain('@media (pointer: coarse)');
  expect(a11y).toContain('min-block-size: 44px');
  const table=readFileSync('app/components/workspace/hercules/original/components/ui/table.tsx','utf8');
  expect(table).toContain('overflow-x-auto');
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
  expect(analytics).toContain("fontSize: 14");
  expect(search).toContain("fontSize: 16");
  expect(search).toContain("<OriginalInput");
  expect(search).toContain("<OriginalButton");
 });
});
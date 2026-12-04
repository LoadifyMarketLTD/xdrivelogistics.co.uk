import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const source=readFileSync('app/super-admin/action-centre/page.tsx','utf8');
describe('Super Admin structural consolidation',()=>{
 it('uses one shared presentation authority for the case register',()=>{
  for(const component of ['Page','PageHeader','MetricGrid','MetricCard','SectionCard','FilterBar','DataGrid','StatusBadge'])expect(source).toContain('<SuperAdmin'+component);
  expect(source).not.toContain('actionCentre.module.css');
  expect(source).not.toContain('<table');
  expect(source).not.toContain('function Metric(');
  expect(source).toContain('label="Action Centre filters"');
 });
 it('keeps case severity distinct from workflow status',()=>{
  expect(source).toContain("P0:'danger', P1:'warning'");
  expect(source).toContain("open:'info'");
  expect(source).toContain("waiting:'warning', resolved:'success', closed:'neutral'");
 });
 it('preserves protected data and does not treat an unavailable registry as empty',()=>{
  expect(source).toContain("allowedRoles={['owner']}");
  expect(source).toContain('/api/super-admin/cases?');
  expect(source).toContain('getAuthHeader()');
  expect(source).toContain("error || available === false ? <SuperAdminUnavailableState");
  expect(source).toContain("router.push('/super-admin/action-centre/'+item.id)");
  expect(source).toContain('setAssignee(event.target.value)');
  expect(source).toContain('setSeverity(event.target.value)');
  expect(source).toContain('setStatus(event.target.value)');
  expect(source).toContain('setQuery(event.target.value)');
 });
});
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
  expect(source).toContain("router.push(`/super-admin/action-centre/${encodeURIComponent(item.id)}`)");
  expect(source).toContain('setAssignee(event.target.value)');
  expect(source).toContain('setSeverity(event.target.value)');
  expect(source).toContain('setStatus(event.target.value)');
  expect(source).toContain('setQuery(event.target.value)');
 });
});
describe('Shared operations presentation',()=>{
 it('uses the canonical header and KPI anatomy in the operations cockpit',()=>{
  const cockpit=readFileSync('app/super-admin/operations/control-centre/page.tsx','utf8');
  expect(cockpit).toContain('<SuperAdminPageHeader');
  expect(cockpit).toContain('<SuperAdminMetricGrid>');
  expect(cockpit.match(/<SuperAdminMetricCard\b/g)).toHaveLength(6);
  expect(cockpit).not.toContain('function KpiCard(');
  expect(cockpit).toContain('valueKind="financial"');
  expect(cockpit).toContain("window.addEventListener('xdrive-super-admin-refresh-live-data'");
 });
 it('defines count and monetary typography in the same shared primitive',()=>{
  const primitive=readFileSync('app/super-admin/_components/SuperAdminEnterprisePrimitives.tsx','utf8');
  expect(primitive).toContain('valueKind === "financial" ? "text-xl sm:text-2xl tabular-nums"');
  expect(primitive).toContain('valueKind === "text" ? "text-base font-semibold break-words"');
 });
});
describe('Shared map control geometry',()=>{
 it('uses the same legend and preset controls across operational surfaces',()=>{
  const map=readFileSync('app/super-admin/_components/SuperAdminOperationalMap.tsx','utf8');
  const cockpit=readFileSync('app/super-admin/operations/control-centre/page.tsx','utf8');
  expect(map).toContain('wrap.className = "grid grid-cols-2 gap-2 rounded-xl border bg-card p-2"');
  expect(map).toContain('button.className = buttonVariants({ variant: "secondary", size: "lg", className: "min-h-11" })');
  expect(map).toContain('button.onclick = () => map.setView');
  expect(map).toContain('Pickup to delivery connection (not a road route)');
  expect(map).not.toContain('SuperAdminEnterprisePrimitives.module.css');
  expect(cockpit).not.toContain('styles.mapLegend');
 });
});
import fs from 'node:fs';
import path from 'node:path';
const read=(p:string)=>fs.readFileSync(path.join(process.cwd(),p),'utf8');
describe('Original Owner Driver dashboard geometry contract',()=>{
 const page=read('app/driver/page.tsx');
 const original=read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx');
 it('transfers the six original KPI cards and real readiness values, not legacy quota geometry',()=>{
  expect(page).toContain('return <HerculesOwnerDriverDashboard');
  expect(page).toContain('availability={humanize(profile?.availability_status)}');
  expect(page).toContain('vehicle={vehicle?.reg_plate');
  expect(page).toContain('futurePosition={profile?.future_position??null}');
  const cards=original.slice(original.indexOf('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6'),original.indexOf('<Panel title="Loads near you"'));
  expect(cards.match(/<KpiCard /g)).toHaveLength(6);
  expect(original).toContain('<Panel title="My position"');
  expect(original).toContain('p.availability');
  expect(original).toContain('p.vehicle');
  expect(original).toContain('p.futurePosition');
 });
 it('uses responsive original grids without stale driver CSS',()=>{
  expect(original).toContain('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6');
  expect(original).toContain('grid gap-4 xl:grid-cols-2');
  expect(original).not.toContain('driver-prototype-parity.css');
  expect(page).not.toContain('driver-dashboard-readiness__grid');
 });
});

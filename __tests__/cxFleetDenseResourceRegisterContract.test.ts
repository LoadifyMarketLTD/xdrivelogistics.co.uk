import fs from 'node:fs';
import path from 'node:path';

const fleet = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/FleetControlDashboardHome.tsx'), 'utf8');

describe('CX-density My Fleet resource register', () => {
  it('keeps the dense fleet resource register', () => {
    expect(fleet).toContain('title="Reports & Statistics"');
    expect(fleet).toContain('title="Activity at a glance"');
    expect(fleet).toContain('<KpiCard');
    expect(fleet).toContain('Fleet resource register');
    expect(fleet).toContain('Current location / tracked');
    expect(fleet).toContain('Future position');
    expect(fleet).toContain('Return journey');
    expect(fleet).toContain('Advertise');
    expect(fleet).not.toContain('<OperationalWorkspaceGrid');
    expect(fleet).not.toContain('<OperationalAttentionRail');
    expect(fleet).not.toContain('<DashboardHomeHeader');
  });

  it('reuses real operations intelligence instead of prototype data', () => {
    expect(fleet).toContain('useOperationsIntelligence(data.companyId)');
    expect(fleet).toContain('intelligence.futureByDriver');
    expect(fleet).toContain('intelligence.journeyByDriver');
    expect(fleet).toContain('intelligence.advertisingByVehicle');
    expect(fleet).not.toContain('Mercedes Sprinter');
    expect(fleet).not.toContain('BD57 XDL');
  });

  it('uses responsive shared filter geometry for the Fleet resource register and Future Position editor', () => {
    const resourceRoute = fs.readFileSync(path.join(process.cwd(), 'app/admin/fleet/resources/page.tsx'), 'utf8');
    expect(resourceRoute).toContain('grid gap-3 md:grid-cols-2');
    expect(resourceRoute).toContain('grid gap-3 md:grid-cols-2 xl:grid-cols-4');
    expect(resourceRoute).toContain('<NativeSelect className="w-full"');
    expect(resourceRoute).toContain('<Input');
    expect(resourceRoute).not.toContain('workspace-filter-fields');
  });

  it('retains canonical fleet routes and server-side eligibility truth', () => {
    for (const route of ['/admin/fleet/assignments','/admin/fleet/drivers','/admin/fleet/vehicles','/admin/fleet/positions','/admin/fleet/returns','/admin/fleet/compliance']) expect(fleet).toContain(route);
    expect(fleet).toContain("router.push('/admin/fleet/assignments')");
  });
});

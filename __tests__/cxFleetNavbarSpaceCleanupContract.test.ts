import fs from 'node:fs';
import path from 'node:path';

const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
const fleet = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/FleetControlDashboardHome.tsx'), 'utf8');

describe('carrier navbar and Fleet header space cleanup', () => {
  it('keeps one compact workspace identity and suppresses redundant carrier company text', () => {
    const sidebar = fs.readFileSync(path.join(process.cwd(),'app/components/workspace/hercules/original/components/console/app-sidebar.tsx'),'utf8');
    const workspace = fs.readFileSync(path.join(process.cwd(),'app/components/workspace/hercules/workspace-shell.tsx'),'utf8');
    expect(workspace).toContain('<AppSidebar groups={nav}');
    expect(sidebar.match(/data-hercules-workspace-identity/g)).toHaveLength(1);
    expect(sidebar).toContain('{roleLabel}');
    expect(sidebar).toContain('{companyName}');
  });

  it('keeps Fleet actions inside the canonical Reports & Statistics card instead of a separate page header', () => {
    const cardStart = fleet.indexOf('title="Reports & Statistics"');
    const cardEnd = fleet.indexOf('title="Activity at a glance"', cardStart);
    const card = fleet.slice(cardStart, cardEnd);
    expect(cardStart).toBeGreaterThanOrEqual(0);
    expect(card).toContain('Allocate Jobs');
    expect(card).toContain('Refresh');
    expect(fleet).not.toContain('<DashboardHomeHeader');
    expect(card).not.toContain('>Post Load<');
    expect(card).not.toContain('>Drivers<');
    expect(card).not.toContain('>Vehicles<');
    expect(card).not.toContain('>Live Positions<');
  });

  it('retains the real Fleet routes elsewhere in the operational page', () => {
    expect(fleet).toContain("router.push('/admin/fleet/assignments')");
    expect(fleet).toContain("router.push('/admin/fleet/drivers')");
    expect(fleet).toContain("router.push('/admin/fleet/vehicles')");
    expect(fleet).toContain("router.push('/admin/fleet/positions')");
  });
});

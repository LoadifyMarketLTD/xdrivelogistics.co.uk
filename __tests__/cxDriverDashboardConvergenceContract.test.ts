import fs from 'node:fs';
import path from 'node:path';

describe('Driver canonical dashboard convergence contract', () => {
  const page = fs.readFileSync(path.join(process.cwd(), 'app/driver/page.tsx'), 'utf8');
  const parityCss = fs.readFileSync(path.join(process.cwd(), 'app/driver/driver-prototype-parity.css'), 'utf8');
  const measuredCss = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/workspace-measured-cx-baseline.css'), 'utf8');
  const company = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver.tsx'), 'utf8');
  const owner = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx'), 'utf8');
  const layout = fs.readFileSync(path.join(process.cwd(), 'app/driver/layout.tsx'), 'utf8');

  it('keeps current execution and the canonical next action as the primary driver workflow', () => {
    expect(page).toContain('currentAction={currentJob&&currentAction?');
    expect(page).toContain('onClick={()=>void runCurrentAction()}');
    expect(page).toContain('onClick={()=>void requestJobCancellation(currentJob.id)}');
    expect(company.indexOf('title="Current job"')).toBeGreaterThan(-1);
    expect(company).toMatch(/\{currentAction\}\s*<Button[^>]*onClick=\{\(\) => setJobId\(current\.id\)\}/);
    expect(page).toContain('nextDriverExecutionStatus(currentStatus)');
    expect(page).toContain("supabase.rpc('driver_update_job_status_atomic'");
  });

  it('uses the current operational hierarchy', () => {
    let previous = -1;
    for (const marker of ['title="Current job"', 'title="New assignments"', 'title="My schedule"', 'title="Driver readiness"']) {
      expect(company.indexOf(marker), marker).toBeGreaterThan(previous);
      previous = company.indexOf(marker);
    }
    expect(company).toContain('title="Proof of delivery outstanding"');
  });

  it('keeps the retired PR675 dashboard layers out of the Driver layout', () => {
    for (const layer of ['driver-prototype-parity', 'driver-dashboard-reference', 'driver-dashboard-cx-close', 'driver-dashboard-prototype-exact']) {
      expect(layout).not.toContain(layer);
    }
  });
  it('does not rewrite lifecycle authority or move desktop density into Expo mobile', () => {
    expect(page).toContain('p_next_status: nextStatus');
    // Shared measured CSS owns mobile operational records; a generic Driver
    // parity media override would compete with the canonical 52px rows.
    expect(measuredCss).toContain('@media (max-width: 768px)');
    expect(measuredCss).toContain('.xdrive-workspace-measured:not(:has([data-hercules-original-sidebar-shell=true])) .driver-load-row__top,');
    expect(measuredCss).toContain('grid-template-columns: 1fr !important;');
    expect(parityCss).not.toMatch(/@media \(max-width: 768px\)\s*\{\s*\.xdrive-driver-workspace \.driver-load-row__top/);
    expect(page).not.toContain('apps/driver-mobile');
  });

  it('keeps role separation and degraded data truthful', () => {
    expect(page).toContain("const ownerDriver = workspaceRole === 'owner_driver'");
    expect(owner).toContain('title="Reports & statistics"');
    expect(owner).toContain('title="Accounts payable"');
    expect(company).not.toContain('title="Accounts payable"');
    expect(page).toContain('/api/driver/dashboard/commercial-summary');
    expect(page).toContain("metricUnavailable={jobsDataset.availability !== 'available' || jobsDataset.partialData || jobsDataset.limitedData}");
    expect(company).toContain('metricUnavailable ? null : formatNumber(value)');
    expect(company).toContain('Assignment data incomplete or unavailable.');
    expect(owner).toContain('Assignment data unavailable or incomplete.');
    expect(page).toContain("fetch('/api/driver/vehicles'");
  });
});

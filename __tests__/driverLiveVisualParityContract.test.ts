import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('live Driver Original Hercules parity contract', () => {
  it('uses the unified operational shell with Driver and Owner Driver modules', () => {
    const shell = read('app/components/workspace/useWorkspaceBinding.ts');
    const roles = read('lib/workspaceRole.ts');
    const adapter = read('app/driver/_components/DriverTopWorkspaceShell.tsx');
    for (const label of ['My Jobs','Diary','Availability','Vehicle','Directory','Return Journeys','Loads','Quotes','Won Work','Auto-match & Alerts','Freight Vision','Invoices']) {
      expect(roles).toContain(`label: '${label}'`);
    }
    expect(read('app/components/workspace/hercules/workspace-shell.tsx')).toContain('data-hercules-original-sidebar-shell');
    expect(read('app/components/workspace/hercules/workspace-shell.tsx')).toContain('<MobileNav');
    expect(shell).toContain('composeDriverPrimaryNav');
    expect(adapter).toContain('return <ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>');
    expect(adapter).not.toContain('main-nav');
  });

  it('mounts both exact Original dashboard components and preserves authenticated assignment, readiness and unknown data', () => {
    const page = read('app/driver/page.tsx');
    const original = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver.tsx');
    const owner = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx');
    for (const marker of ['<HerculesDriverDashboard','<HerculesOwnerDriverDashboard','jobs={myJobs} current={currentJob}','onAccept={(job)=>void transitionJob','currentAction={currentJob&&currentAction','readiness={<','upcomingJobs={upcomingJobs}','jobsKnown={jobsDataset.availability','bidsKnown={bidsKnown}']) expect(page).toContain(marker);
    expect(original).toContain('Driver readiness');
    expect(original).toContain('metricUnavailable ? null');
    expect(original).toContain('Upcoming');
    expect(original).toContain('sorted.filter((j) => normalizedJobStatus(j) === "accepted")');
    expect(original).toContain('value={metric(upcoming.length)}');
    expect(owner).toContain('[...p.activeJobs, ...p.upcomingJobs].filter');
    expect(owner).toContain('Active and upcoming bookings');
    expect(owner).toContain('jobs={active.slice(0, 6).map(driverJobRow)}');
    expect(owner).toContain('p.jobsKnown ? message : "Assignment data unavailable or incomplete."');
    expect(owner).toContain('Unavailable');
    for (const removed of ['xd2-hero','xd2-kpis','xd2-primary-grid','xd2-secondary-grid','xd2-finance','xd2-bottom-grid']) {
      expect(page).not.toContain(removed);
    }
  });

  it('uses the Original PageContainer and PageHeader directly without the obsolete secondary shell', () => {
    const route = read('app/driver/load-alerts/page.tsx');
    expect(route).toContain('original/components/page-container');
    expect(route).toContain('original/components/page-header');
    expect(route.match(/<PageContainer\b/g)).toHaveLength(1);
    expect(route.match(/<PageHeader\b/g)).toHaveLength(1);
    expect(route).toContain('toolbar={<DriverIntegratedNav');
    expect(route).not.toContain('DriverWorkspaceShell');
    expect(fs.existsSync(path.join(process.cwd(),'app/driver/_components/DriverWorkspaceShell.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(),'app/driver/driver-account.css'))).toBe(false);
  });
});

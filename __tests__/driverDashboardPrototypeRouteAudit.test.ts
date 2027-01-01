import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('Driver execution dashboard contract', () => {
  const page = read('app/driver/page.tsx');
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const original = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver.tsx');
  const owner = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx');

  it('keeps the home screen focused on current execution', () => {
    for (const marker of ['Current job','Next stop','My schedule','Driver readiness']) expect(original).toContain(marker);
    expect(page).toContain('currentAction={currentJob&&currentAction?');
    expect(page).toContain('onClick={()=>void runCurrentAction()}');
    expect(page).toContain('current={currentJob}');
  });

  it('uses the canonical shared lifecycle and mutation authority', () => {
    expect(page).toContain('workspaceJobPresentationStatus');
    expect(page).toContain('jobLifecyclePresentationGroup');
    expect(page).toContain('nextDriverExecutionStatus');
    expect(page).toContain("supabase.rpc('driver_update_job_status_atomic'");
  });

  it('keeps evidence-gated pickup and delivery steps on the full job screen', () => {
    expect(page).toContain("label: 'Add collection evidence'");
    expect(page).toContain("label: 'Capture POD'");
    expect(page).toContain("mode: 'open'");
  });

  it('does not load marketplace data for an employed Driver dashboard', () => {
    expect(page).not.toContain("fetch('/api/driver/marketplace/loads'");
    expect(page).not.toContain('Matching loads');
    expect(page).not.toContain('Recent Bookings');
  });

  it('shows commercial tools only when commercial authority exists', () => {
    expect(page).toContain("const commercialAccess = ownerDriver || user?.canCommercialBid === true");
    expect(page).toContain('if (!ownerDriver)');
    expect(page).toContain('return <HerculesOwnerDriverDashboard');
    expect(owner).toContain('Reports & statistics');
    expect(owner).toContain('Accounts payable');
    expect(page).toContain('/api/driver/dashboard/commercial-summary');
    expect(page).toContain('additional={commercialAccess?<Panel');
    for (const route of ['/driver/loads','/driver/quotes','/driver/won-work','/driver/nearby','/driver/returns']) expect(page + shell).toContain(route);
    expect(page).not.toContain('Owner-driver commercial tools');
  });

  it('keeps core execution routes one click away through the unified shell', () => {
    for (const route of ['/driver/jobs','/driver/history','/driver/availability','/driver/vehicles','/driver/documents','/driver/messages','/driver/event-log']) expect(page + shell).toContain(route);
  });
});

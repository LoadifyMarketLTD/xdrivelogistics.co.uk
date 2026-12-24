import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('operational Hercules fixture isolation', () => {
  const binding = readFileSync('app/components/workspace/useWorkspaceBinding.ts', 'utf8');
  it('requires resolved authentication and real capability checks', () => {
    expect(binding).toContain('Boolean(!authLoading && user)');
    expect(binding).toContain('if (!workspaceRoleReady) return []');
    expect(binding).toContain('filterWorkspaceNavByAccess(base, role, user)');
    expect(binding).toContain('Boolean(primaryAction) && isCapabilityAllowedForPath');
  });
  it('has no demonstration overrides in the operational binding', () => {
    expect(binding).not.toMatch(/fixtureCompanyName|fixtureHerculesSidebar|fixtureRouteFor|visual-fixture/);
  });
  it('removes retired demonstration renderers and routes', () => {
    for (const path of ['app/components/workspace/JobsVisualFixture.tsx','app/components/workspace/TopWorkspaceVisualFixture.tsx','app/components/workspace/WorkspaceVisualFixture.tsx','app/visual-fixture/jobs/page.tsx','app/visual-fixture/workspace/[role]/page.tsx','app/visual-fixture/loads/page.tsx','app/visual-fixture/quotes/page.tsx','app/visual-fixture/diary/page.tsx']) {
      expect(existsSync(path), path).toBe(false);
    }
  });
});

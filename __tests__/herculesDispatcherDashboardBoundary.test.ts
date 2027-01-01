import fs from 'node:fs';
import path from 'node:path';

describe('Dispatcher Hercules dashboard contract', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx'),
    'utf8',
  );

  it('uses the canonical execution-company rule instead of job ownership fallback', () => {
    expect(source).toContain('isCompanyExecutionJob(job,data.companyId)');
    expect(source).not.toContain('(job.awarded_carrier_company_id ?? job.company_id) === data.companyId');
  });
  it('preserves dispatcher-only operational boundaries and verified routes', () => {
    expect(source).not.toContain('/admin/finance');
    expect(source).not.toContain('/admin/marketplace');
    for (const route of ['/admin/fleet/assignments', '/admin/fleet/positions', '/admin/diary', '/admin/incidents']) {
      expect(source).toContain(route);
    }
    const shell = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'), 'utf8');
    const dispatcherNav = shell.slice(shell.indexOf('function composeDispatcherPrimaryNav'), shell.indexOf('export function composeBrokerPrototypeNav'));
    expect(dispatcherNav).toContain("'/admin/action-centre'");
    expect(dispatcherNav).toContain("'/admin/bulk-import'");
  });
});

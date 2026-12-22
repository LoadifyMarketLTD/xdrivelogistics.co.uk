import fs from 'node:fs';
import path from 'node:path';

describe('Carrier CX dashboard convergence contract', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/components/workspace/hercules/company-owner-reporting.tsx'),
    'utf8',
  );

  it('keeps every company owner reporting section', () => {
    for (const label of [
      'Reports & Statistics',
      'Latest Bookings',
      'Accounts Payable',
      'Reports',
      'Feedback in Last 90 Days',
      'Compliance - Manage Your Suppliers',
      'Gross Margin',
      'Sub-contract Spend',
    ]) {
      expect(source).toContain(label);
    }
  });

  it('removes the duplicated operational workboard from the Dashboard surface', () => {
    expect(source).not.toContain('Operational workboard');
    expect(source).not.toContain('<OperationalPageLayout');
    expect(source).not.toContain('<OperationalFilters');
    expect(source).toContain('Member / Driver / ID');
    expect(source).toContain('Load ID / Ref');
    expect(source).toContain('isCompanyExecutionJob(job, data.companyId)');
  });

  it('keeps dashboard actions connected to real XDrive registers and leaves global surfaces in canonical navigation', () => {
    for (const route of [
      '/admin/won-work',
      '/admin/invoices',
      '/admin/diary',
      '/admin/fleet/assignments',
      '/admin/fleet/returns',
      '/admin/marketplace/directory',
      '/admin/jobs/',
    ]) {
      expect(source).toContain(route);
    }

    const shell = fs.readFileSync(
      path.join(process.cwd(), 'app/components/workspace/useWorkspaceBinding.ts'),
      'utf8',
    );
    expect(shell).toContain("['carrier-loads', 'Loads', '/admin/marketplace']");
    expect(shell).toContain("['carrier-live-availability', 'Live Availability', '/admin/live-availability']");
  });
});

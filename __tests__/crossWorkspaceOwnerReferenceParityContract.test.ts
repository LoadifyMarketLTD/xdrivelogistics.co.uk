import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('Owner-reference shell and dashboard convergence', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const dispatcher = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx');
  const finance = read('app/components/workspace/FinanceControlDashboardHome.tsx');
  const compliance = read('app/components/workspace/ComplianceControlDashboardHome.tsx');

  it('uses the same identity and top-action shell structure for company workspaces', () => {
    expect(shell).toContain('<div className="top-workspace-shell__identity">');
    expect(shell).toContain('<strong>{companyName}</strong>');
    expect(shell).not.toContain('!CARRIER_NAV_ROLES.has(role) && (');
    expect(shell).toContain("role === 'customer' ||");
    expect(shell).toContain("role === 'broker' ||");
    expect(shell).toContain("'/customer/network/directory'");
    expect(shell).toContain("'/broker/carrier-network/directory'");
  });

  it('keeps Dispatcher, Finance and Compliance on original Hercules components with their role actions', () => {
    for (const role of [dispatcher, finance, compliance]) for (const element of ['<PageHeader', '<KpiCard', '<Panel']) expect(role).toContain(element);
    expect(dispatcher).toContain('/admin/fleet/assignments');
    expect(finance).toContain('/admin/finance/customer-invoices');
    expect(compliance).toContain('/admin/documents/expiry');
  });
});

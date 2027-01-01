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
    const original=read('app/components/workspace/hercules/workspace-shell.tsx');
    const sidebar=read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
    const topbar=read('app/components/workspace/hercules/original/components/console/top-bar.tsx');
    expect(original).toContain('companyName={p.companyName}');
    expect(sidebar).toContain('data-hercules-workspace-identity');
    expect(sidebar).toContain('title={companyName}>{companyName}');
    expect(topbar).toContain('{p.roleLabel}');
    expect(topbar).toContain('{p.companyName}');
    expect(shell).toContain('canOpenTopBarPath');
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

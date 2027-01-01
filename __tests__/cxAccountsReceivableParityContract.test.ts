import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveWorkspaceRole } from '../lib/workspaceRole';
import { hasWorkspaceCapabilityForContext } from '../lib/roleCapabilities';

const ui = readFileSync(resolve(process.cwd(), 'app/components/workspace/WorkspaceFinanceControl.tsx'), 'utf8');
const route = readFileSync(resolve(process.cwd(), 'app/api/workspace/finance/control/route.ts'), 'utf8');
const page = readFileSync(resolve(process.cwd(), 'app/admin/finance/page.tsx'), 'utf8');
const statements = readFileSync(resolve(process.cwd(), 'app/admin/finance/statements/page.tsx'), 'utf8');

describe('CX Accounts Receivable parity contract', () => {
  it('keeps every Accounts Receivable view in workflow order for the carrier workspace', () => {
    const carrierTabs = ui.slice(ui.indexOf("const tabs: Array<[View, string]> = role === 'carrier'"), ui.indexOf("const viewSwitcher"));
    const labels = [
      "['dashboard', 'Dashboard']",
      "['all', 'All']",
      "['receivable', 'Accounts Receivable']",
      "['ready', 'Ready to Invoice']",
      "['awaiting', 'Awaiting Payment']",
      "['paid', 'Paid']",
      "['customers', 'Customers']",
      "['archive', 'Archive']",
      "['statements', 'Statements']",
    ];
    let previous = -1;
    for (const label of labels) {
      const index = carrierTabs.indexOf(label);
      expect(index, label).toBeGreaterThan(previous);
      previous = index;
    }
    expect(page).toContain('<WorkspaceFinanceControl role="carrier" />');
  });

  it('provides customer filtering, CSV export and invoiced/payment aggregates', () => {
    expect(ui).toContain('aria-label="Search customers"');
    expect(ui).toContain('xdrive-accounts-receivable-customers.csv');
    expect(ui).toContain('<TableHead>Invoices</TableHead>');
    expect(ui).toContain('<TableHead>Payments</TableHead>');
    for (const shown of ['totalInvoicedNet', 'totalInvoicedGross', 'paymentsReceivedCount', 'paymentsReceivedGross']) {
      expect(ui).toMatch(new RegExp(`<TableCell>[^<]*customer\\.${shown}`));
    }
    for (const field of [
      'totalInvoicedCount',
      'totalInvoicedNet',
      'totalInvoicedGross',
      'paymentsReceivedCount',
      'paymentsReceivedNet',
      'paymentsReceivedGross',
    ]) {
      expect(route).toContain(field);
    }
    expect(route).toContain("select('id, name, xd_id')");
  });

  it('keeps statements as an income-statement workflow with invoice-date and range controls', () => {
    expect(ui).toContain("router.push('/admin/finance/statements')");
    expect(statements).toContain('Income Statement');
    expect(statements).toContain('Invoice date');
    expect(statements).toContain('FROM');
    expect(statements).toContain('TO');
    expect(statements).toContain('Generate');
  });

  it('uses canonical finance capabilities so legitimate broker/customer finance remains available while operational roles stay blocked', () => {
    expect(route).toContain('resolveWorkspaceRole');
    expect(route).toContain("hasWorkspaceCapabilityForContext(workspaceRole, 'invoices.customer.manage', { membershipRole })");
    expect(route).toContain("hasWorkspaceCapabilityForContext(workspaceRole, 'invoices.carrier.manage', { membershipRole })");
    expect(route).toContain('Finance access is not available for this workspace role.');

    const financeCases = [
      { input: { role: 'company_admin', membershipRole: 'owner' }, allowed: true },
      { input: { role: 'company_admin', membershipRole: 'admin' }, allowed: true },
      { input: { role: 'company_staff', membershipRole: 'finance' }, allowed: true },
      { input: { role: 'broker', membershipRole: 'member' }, allowed: true },
      { input: { role: 'customer', membershipRole: 'member' }, allowed: true },
      { input: { role: 'company_admin', membershipRole: 'dispatcher' }, allowed: false },
      { input: { role: 'driver', membershipRole: 'member' }, allowed: false },
      { input: { role: 'company_staff', membershipRole: 'viewer' }, allowed: false },
    ] as const;

    for (const testCase of financeCases) {
      const workspaceRole = resolveWorkspaceRole(testCase.input);
      const allowed = hasWorkspaceCapabilityForContext(workspaceRole, 'invoices.customer.manage', { membershipRole: testCase.input.membershipRole })
        || hasWorkspaceCapabilityForContext(workspaceRole, 'invoices.carrier.manage', { membershipRole: testCase.input.membershipRole });
      expect(allowed).toBe(testCase.allowed);
    }
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  resolve(process.cwd(), 'app/components/workspace/WorkspaceFinanceControl.tsx'),
  'utf8',
);

const finance = readFileSync(resolve(process.cwd(), 'app/components/workspace/hercules/original/routes/_app/finance.tsx'), 'utf8');
// These are source-contract regression checks, not authenticated browser tests.
describe('Company Admin finance navigation contract', () => {
  it('keeps receivable and payable registers available to carrier admins', () => {
    expect(source).toContain("['receivable', 'Accounts Receivable']");
    expect(source).toContain("['payable', 'Accounts Payable']");
    expect(source).toContain("if (view === 'receivable') return invoices.filter((invoice) => invoice.direction === 'receivable')");
    expect(source).toContain("if (view === 'payable') return invoices.filter((invoice) => invoice.direction === 'payable')");
    expect(source).not.toContain("invoices.filter((invoice) => invoice.direction === 'receivable')\n      : invoices");
  });

  it('opens payable invoices in their dedicated detail workspace', () => {
    expect(source).toContain("invoice.direction === 'payable'");
    expect(source).toContain("`/admin/finance/carrier-invoices/${invoice.id}`");
    expect(source).toContain("`/admin/invoices/${invoice.id}`");
  });

  it('shows carrier payable exposure separately from receivable exposure', () => {
    expect(finance).toContain('ledgerRows(invoices, "payable")');
    expect(finance).toContain('ledgerRows(invoices, "receivable")');
    expect(finance).toContain('const book = isSales ? sales : purchases');
    expect(finance).toContain('const m = ledgerMetrics(book, available)');
    expect(finance).toContain('label={isSales ? "Receivable" : "Payable"} value={cash(m.outstanding, m.currency)}');
    expect(finance).toContain('if (value === null || !currency || !Number.isFinite(value)) return null');
    expect(source).toContain("summary?.payableAging?.[bucket]");
    expect(source).toContain("summary?.receivableAging?.[bucket]");
  });
});

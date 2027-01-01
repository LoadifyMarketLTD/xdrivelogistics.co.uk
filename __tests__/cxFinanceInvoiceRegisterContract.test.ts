import fs from 'node:fs';
import path from 'node:path';

const page = fs.readFileSync(path.join(process.cwd(), 'app/admin/invoices/page.tsx'), 'utf8');
const originalTable = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/hercules/original/components/data-table.tsx'), 'utf8');

describe('CX-close finance invoice register', () => {
  it('shows accounting signals and a counted filter for every invoice state', () => {
    for (const label of ['Draft', 'Outstanding', 'Overdue', 'Collected']) expect(page).toContain(`<KpiCard label="${label}"`);
    expect(page).toContain("label:f==='Sent'?'Awaiting Payment':f,count:available?counts[f]:null");
    expect(page).toContain('value={available?money(totals.outstanding):null}');
  });

  it('keeps the verified invoice lifecycle and payment-detail route', () => {
    expect(page).toContain("['All', 'Draft', 'Sent', 'Overdue', 'Paid', 'Disputed', 'Cancelled']");
    expect(page).toContain('Record Payment');
    expect(page).toContain('toCanonicalPaymentStatus');
    expect(page).toContain("router.push('/admin/invoices/'+i.id)");
  });

  it('does not fabricate unverified SmartPay/CX accounting actions', () => {
    expect(page).not.toContain('Ready to Invoice / external invoice parity');
    expect(page).not.toContain('current invoice schema');
    expect(page).not.toContain('parity-ledger');
  });

  it('uses original Hercules table and counted toolbar', () => {
    expect(page).toContain('<DataTable rows={filteredInvoices}');
    expect(page).toContain('<TableToolbar search={searchTerm}');
    expect(page).toContain('<KpiCard');
    expect(originalTable).toContain('<Table');
    expect(page).not.toContain('invoice-register-exchange.css');
  });

  it('does not couple finance to Super Admin', () => {
    expect(page).not.toContain('/super-admin');
    expect(originalTable).not.toContain('/super-admin');
  });
});

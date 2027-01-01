import fs from 'node:fs';
import path from 'node:path';

const delivery = fs.readFileSync(path.join(process.cwd(), 'lib/server/invoiceDelivery.ts'), 'utf8');
const defaultsApi = fs.readFileSync(path.join(process.cwd(), 'app/api/driver/finance/invoices/[id]/email-defaults/route.ts'), 'utf8');
const panel = fs.readFileSync(path.join(process.cwd(), 'app/driver/finance/invoices/[id]/DriverInvoiceEmailPanel.tsx'), 'utf8');
const template = fs.readFileSync(path.join(process.cwd(), 'lib/invoiceEmailTemplate.ts'), 'utf8');

describe('company-level invoice email defaults', () => {
  it('uses company template before the canonical XDrive fallback', () => {
    expect(delivery).toContain("select('invoice_email_subject_template,invoice_email_message_template')");
    expect(delivery).toContain('requestedSubject || companySubjectTemplate || DEFAULT_INVOICE_EMAIL_SUBJECT');
    expect(delivery).toContain('requestedMessage || companyMessageTemplate || DEFAULT_INVOICE_EMAIL_MESSAGE');
  });

  it('loads the saved company default for authorised invoice senders', () => {
    expect(defaultsApi).toContain('requireDriverFinanceAccess(request)');
    expect(defaultsApi).toContain(".eq('company_id', access.context.companyId)");
    expect(panel).toContain('/email-defaults`');
    expect(panel).toContain('setCompanySubjectDefault(payload.subject)');
    expect(panel).toContain('setCompanyMessageDefault(payload.message)');
    expect(panel).toContain('templateReady &&');
  });

  it('keeps Owner Driver invoice delivery actions responsive in the exact Original controls', () => {
    expect(panel).toContain('md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]');
    expect(panel).toContain('xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]');
    expect(panel).toContain('hercules/original/components/ui/button');
    expect(panel).toContain('hercules/original/components/ui/input');
    expect(panel).toContain('hercules/original/components/ui/textarea');
    expect(panel).toContain('onClick={() => void sendInvoice()}');
    expect(panel).toContain('onClick={() => void previewInvoice');
    expect(panel).toContain('canSend');
    expect(panel).not.toContain('workspace-filter-fields');
  });

  it('retains the XDrive statutory late-payment wording and no weekly penalty', () => {
    expect(template).toContain('statutory interest and recovery-cost compensation where applicable');
    expect(template).not.toContain('£25.00 per week');
    expect(template).not.toContain('more than 7 days overdue');
  });
});

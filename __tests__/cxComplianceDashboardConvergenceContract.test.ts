import fs from 'node:fs';
import path from 'node:path';

describe('Compliance CX convergence contract', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/components/workspace/ComplianceControlDashboardHome.tsx'),
    'utf8',
  );

  it('uses the original Hercules KPI, panel and table components', () => {
    for (const element of ['<PageHeader', '<KpiCard', '<Panel', '<DataTable']) expect(source).toContain(element);
    expect(source).not.toContain('OperationalConvergence');
  });

  it('keeps compliance work role-specific', () => {
    expect(source).toContain('title="Compliance coverage"');
    expect(source).toContain('title="Reports"');
    expect(source).toContain('Priority verification and expiry work.');
    expect(source.indexOf('title="Priority documents"')).toBeLessThan(source.indexOf('Incidents requiring follow-up'));
    expect(source).not.toContain('<DashboardHomeHeader');
  });

  it('renders compliance document statuses through the shared visual badge instead of removed inline status colours', () => {
    const documentsPage = fs.readFileSync(path.join(process.cwd(), 'app/admin/documents/page.tsx'), 'utf8');
    expect(documentsPage).toContain("<StatusBadge tone={d.status==='approved'?'success':d.status==='pending'?'warning':'danger'}>{d.status}</StatusBadge>");
    expect(documentsPage).not.toContain('STATUS_COLORS');
  });

  it('preserves truthful unavailable states without exposing backend eligibility language', () => {
    expect(source).toContain("const documentsUnavailable = unavailable(data, ['driverDocuments', 'vehicleDocuments']);");
    expect(source).toContain("const incidentsUnavailable = unavailable(data, ['jobs']);");
    expect(source).toContain('Verification, expiry and compliance position.');
    expect(source).not.toContain('canonical server contract');
  });
});

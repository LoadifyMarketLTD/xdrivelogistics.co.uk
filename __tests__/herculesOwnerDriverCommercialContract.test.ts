import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dashboard = fs.readFileSync(path.join(root, 'app/driver/page.tsx'), 'utf8');

describe('Hercules Owner Driver commercial contract', () => {
  it('keeps the Owner Driver commercial sections on the Hercules dashboard', () => {
    const owner = fs.readFileSync(path.join(root, 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx'), 'utf8');
    for (const title of ['Reports & statistics', 'Accounts payable', 'Latest bookings', 'My jobs']) expect(owner).toContain(`title="${title}"`);
    expect(owner).toContain('to="/driver/reports"');
    expect(owner).toContain('Feedback received (90 days)');
    expect(owner).toContain('Feedback given (90 days)');
    expect(dashboard).toContain('aria-label="Income period"');
    expect(dashboard).toContain('/api/driver/dashboard/commercial-summary');
    expect(dashboard).not.toContain('Owner Driver business desk');
    expect(dashboard).not.toContain('Invoice readiness');
    expect(dashboard).not.toContain('Return capacity');
  });


});

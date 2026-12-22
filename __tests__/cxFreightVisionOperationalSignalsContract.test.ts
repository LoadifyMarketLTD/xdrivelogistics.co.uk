import fs from 'node:fs';
import path from 'node:path';

const source = fs.readFileSync(path.join(process.cwd(), 'app/admin/freight-vision/page.tsx'), 'utf8');

describe('Freight Vision operational signals', () => {
  it('uses Freight Vision specific operational states on Hercules KPI cards', () => {
    expect(source).toContain('trackingSignals.map(');
    expect(source).toContain('<KpiCard');
    for (const label of ['Active jobs', 'On time', 'Behind ETA', 'Late', 'Not tracking', 'Not started']) {
      expect(source).toContain(`label: '${label}'`);
    }
  });

  it('makes each state signal actionable as a tracking filter', () => {
    expect(source).toContain('onSelect={() => setStateFilter(state)} selected={stateFilter === state}');
    for (const state of ['all', 'on_time', 'behind_eta', 'late', 'not_tracking', 'not_started']) expect(source).toContain(`state: '${state}'`);
  });

  it('preserves map, exception register and job inspection', () => {
    expect(source).toContain('FleetPositionMap');
    expect(source).toContain('Exception register');
    expect(source).toContain('Operational timeline');
    expect(source).toContain('Open full job');
  });

  it('keeps Freight Vision live with contextual contact parity', () => {
    expect(source).toContain('useCompanyWorkspaceData');
    expect(source).toContain('useOperationsIntelligence');
    expect(source).toContain('Visible-only background refresh');
    expect(source).not.toContain('window.setInterval');
    expect(source).toContain('/admin/messages?jobId=');
    expect(source).toContain('Message');
    expect(source).toContain('availability_status');
  });

  it('does not introduce Super Admin coupling', () => {
    expect(source).not.toContain('/super-admin');
  });
});

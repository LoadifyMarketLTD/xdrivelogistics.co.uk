import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('Courier Exchange live dashboard layering contract', () => {
  it('removes superseded Driver dashboard styling layers from the actual Original dashboards', () => {
    const page=read('app/driver/page.tsx');
    for(const token of ['driver-reference-dashboard','driver-exact-prototype']) expect(page).not.toContain(token);
    expect(page).toContain('<HerculesDriverDashboard');
    expect(page).toContain('<HerculesOwnerDriverDashboard');
    for(const role of ['driver','owner-driver']) {
      const source=read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/'+role+'.tsx');
      expect(source).toContain('<PageHeader');
      expect(source).toContain('<KpiCard');
      expect(source).toContain('<Panel');
    }
  });

  it('keeps the retired dashboard layers out of the Driver layout', () => {
    const layout = read('app/driver/layout.tsx');
    for (const layer of ['workspace-measured-cx-baseline.css', 'driver-dashboard-reference.css', 'driver-dashboard-cx-close.css', 'driver-dashboard-prototype-exact.css']) {
      expect(layout).not.toContain(layer);
    }
    const page = read('app/driver/page.tsx');
    expect(page).toContain('<HerculesDriverDashboard');
    expect(page).toContain('<HerculesOwnerDriverDashboard');
  });
});

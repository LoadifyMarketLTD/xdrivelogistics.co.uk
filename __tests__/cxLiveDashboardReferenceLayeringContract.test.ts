import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

describe('Courier Exchange live dashboard layering contract', () => {
  it('keeps legacy Driver styling layers subordinate to CX live convergence', () => {
    expect(read('app/driver/page.tsx')).toContain('driver-reference-dashboard');
    expect(read('app/driver/driver-dashboard-reference.css')).toContain('.driver-reference-dashboard');
    expect(read('app/driver/driver-dashboard-cx-close.css')).toContain('.driver-reference-dashboard');
    expect(read('app/driver/driver-dashboard-prototype-exact.css')).toContain('.driver-exact-prototype');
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

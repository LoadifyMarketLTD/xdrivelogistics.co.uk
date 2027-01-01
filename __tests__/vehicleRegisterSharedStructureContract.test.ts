import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('shared vehicle register structure', () => {
  const pages = [
    'app/admin/vehicles/page.tsx',
    'app/driver/vehicles/page.tsx',
    'app/driver/drivers-vehicles/page.tsx',
    'app/components/workspace/VehicleReadinessRecovery.tsx',
    'app/admin/fleet/resources/page.tsx',
    'app/admin/fleet/vehicles/page.tsx',
  ];

  it.each(pages)('%s mounts the original vehicle register page geometry', (file) => {
    const source = read(file);
    if (source.includes('<VehicleRegisterShell')) {
      expect(source).toContain('VehicleRegisterShell');
    } else {
      expect(source).toContain('<PageContainer');
      expect(source).toContain('<PageHeader');
      expect(source).toContain('<Panel');
      expect(source).toContain('/hercules/original/components/page-container');
    }
    expect(source).not.toContain('carrier-register-page--vehicles');
  });

  it('keeps the shared vehicle shell attached to original-compatible page components', () => {
    const source = read('app/components/workspace/VehicleRegisterShell.tsx');
    expect(source).toContain('<PageContainer>');
    expect(source).toContain('<PageHeader registerHeader title={title} description={subtitle} actions={actions}');
    expect(source).toContain('aria-label={ariaLabel}');
    expect(source).not.toContain('carrier-register-toolbar');
  });

});

import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('all workspace settings parity', () => {
  const settings = read('app/components/workspace/RoleSettingsWorkspace.tsx');

  it('uses one shared Original settings navigation for every workspace role', () => {
    expect(settings).toContain('original/components/page-header');
    expect(settings).toContain('<PageHeader');
    expect(settings).toContain('<nav aria-label="Settings sections"');
    expect(settings).toContain('sections.map((item)');
    expect(settings).toContain("aria-current={item.active ? 'page' : undefined}");
    expect(settings).toContain('onClick={item.action}');
    expect(settings).not.toContain('role-settings-nav');
    expect(settings).not.toContain("role !== 'owner' && role !== 'driver'");
    expect(settings).not.toContain('role-settings-layout--topnav');
  });

  it('shows Company Settings in every workspace without widening edit permissions', () => {
    expect(settings).toContain('const companyProfileVisible = true;');
    expect(settings).toContain("{ label: 'Company Settings', action: () => setSection('company'), active: section === 'company' }");
    expect(settings).toContain("const canEditCompany = membershipRole === 'owner' || membershipRole === 'admin';");
    expect(settings).toMatch(/const companyField = [\s\S]{0,400}?disabled: !canEditCompany,/);
    expect(settings).toContain('disabled={!canEditCompany || saving || loading}');
  });

  it('keeps all settings entry pages on the same RoleSettingsWorkspace implementation', () => {
    for (const page of [
      'app/admin/settings/page.tsx',
      'app/driver/settings/page.tsx',
      'app/customer/settings/page.tsx',
      'app/broker/settings/page.tsx',
    ]) {
      expect(read(page)).toContain('RoleSettingsWorkspace');
    }
  });
});

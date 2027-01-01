import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('canonical Settings route tabs parity', () => {
  const layouts = {
    admin: ['app/admin/settings/layout.tsx', '/admin/settings', '/admin/settings/legal-agreements'],
    driver: ['app/driver/settings/layout.tsx', '/driver/settings', '/driver/account/legal-agreements'],
    customer: ['app/customer/settings/layout.tsx', '/customer/settings', '/customer/account/legal-agreements'],
    broker: ['app/broker/settings/layout.tsx', '/broker/settings', '/broker/account/legal-agreements'],
  } as const;

  it.each(Object.entries(layouts))('%s uses the same Settings / Legal & Agreements tab structure', (_role, [file, settingsHref, legalHref]) => {
    const source = read(file);
    if(_role==='customer'||_role==='broker'){
      expect(source).toContain('ShipperRouteTabs');
      const original = read('app/broker/ShipperRouteTabs.tsx');
      expect(original).toContain('original/components/ui/tabs');
      expect(original).toContain('items.some(item=>item.href===href)');
      expect(original).toContain('router.push(href)');
    } else {
      expect(source).toContain('WorkspaceRouteTabs');
      const primitive = read('app/components/workspace/WorkspaceUI.tsx');
      expect(primitive).toContain('if (originalSurface) return <nav');
      expect(primitive).toContain('role="tab" aria-selected={active}');
    }
    expect(source).toContain('ariaLabel="Account settings"');
    expect(source).toContain(`{ href: '${settingsHref}', label: 'Settings' }`);
    expect(source).toContain(`{ href: '${legalHref}', label: 'Legal & Agreements' }`);
  });
});

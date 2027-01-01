import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), 'utf8');

const layouts = [
  'app/customer/layout.tsx',
  'app/broker/layout.tsx',
  'app/admin/layout.tsx',
  'app/driver/layout.tsx',
];

describe('seven operational workspaces share the Hercules Original visual shell', () => {
  it.each(layouts)('%s removes the retired measured wrapper and preserves the real route', (layout) => {
    const source = read(layout);
    for (const wrapper of ['xdrive-workspace-visual', 'xdrive-workspace-measured', 'xdrive-operational-top-workspace', 'xdrive-canonical-workspace']) {
      expect(source).not.toContain(wrapper);
    }
    expect(source).toContain("export const dynamic = 'force-dynamic'");
    expect(source).toMatch(/AdminPlatformShell|ConnectedHerculesWorkspace|DriverMasterLayoutGate/);
  });

  it('loads the scoped Hercules styles from the shared shell', () => {
    expect(read('app/components/workspace/hercules/connected-workspace.tsx')).toContain('<HerculesWorkspaceShell');
    const shell = 'app/components/workspace/hercules/workspace-shell.tsx';
    expect(read(shell)).toContain("import './original/hercules-source-scoped.css'");
    expect(fs.existsSync(path.resolve(path.dirname(shell), 'original/hercules-source-scoped.css'))).toBe(true);
  });

  it('Owner Driver and employed Driver reuse one operational navigation component', () => {
    expect(read('app/driver/_components/DriverTopWorkspaceShell.tsx')).toContain('<ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>');
  });

  it('does not opt Super Admin into the operational visual wrapper', () => {
    const source = read('app/super-admin/layout.tsx');
    expect(source).not.toContain('xdrive-workspace-measured');
  });
});
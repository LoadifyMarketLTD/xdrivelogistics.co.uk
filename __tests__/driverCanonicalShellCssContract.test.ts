import fs from 'node:fs';
import path from 'node:path';

describe('Driver canonical workspace shell CSS contract', () => {
  it('uses the canonical original Hercules driver layout without legacy stylesheet', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'app/driver/layout.tsx'), 'utf8');
    const gate = fs.readFileSync(path.join(process.cwd(), 'app/driver/DriverMasterLayoutGate.tsx'), 'utf8');
    expect(source).toContain('<MobileDriverWorkspaceRedirect><DriverMasterLayoutGate>');
    expect(source).not.toContain('top-workspace-shell.css');
    expect(gate).toContain("resolveWorkspaceRole(user)==='owner_driver'");
    expect(gate).toContain('<DriverTopWorkspaceShell>{children}</DriverTopWorkspaceShell>');
    expect(gate).toContain('<ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>');
  });
});

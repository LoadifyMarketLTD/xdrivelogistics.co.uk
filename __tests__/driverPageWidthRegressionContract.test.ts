import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('driver page width regression contract', () => {
  it('gives the shared Hercules content column room to shrink on small screens', () => {
    const layout = read('app/driver/layout.tsx');
    const shell = read('app/components/workspace/hercules/workspace-shell.tsx');
    expect(layout).not.toContain('driver-page-width-fix.css');
    expect(shell).toContain('flex w-full min-w-0 flex-1 flex-col');
    expect(shell).toContain('min-w-0 flex-1 pb-16 md:pb-0');
  });

  it('keeps Live Availability width with its active map workspace', () => {
    const layout = read('app/driver/layout.tsx');
    const liveWorkspace = read('app/driver/availability/live/DriverAvailabilityLiveWorkspace.tsx');
    const liveCss = read('app/driver/driver-live-availability.css');
    expect(layout).not.toContain('driver-live-availability.css');
    expect(liveWorkspace).toContain("import '../../driver-live-availability.css'");
    expect(liveCss).toContain('.xdrive-driver-workspace .driver-live-availability-canonical{');
    expect(liveCss).toContain('max-width:none;');
    expect(liveCss).toContain('.driver-live-availability-main{width:100%;max-width:none;min-width:0}');
  });

  it('applies the mobile readability overrides only inside the jobs and quotes layouts', () => {
    const layout = read('app/driver/layout.tsx');
    const stylesheet = 'driver-mobile-readability-blueprint.css';
    expect(layout).not.toContain(stylesheet);
    for (const section of ['jobs', 'quotes']) {
      const routeLayout = read(`app/driver/${section}/layout.tsx`);
      expect(routeLayout).toContain(stylesheet);
      expect(routeLayout).toContain(`driver-reference-${section}`);
    }
    const css = read(`app/driver/${stylesheet}`);
    expect(css).toContain('.xdrive-driver-workspace :is(.driver-reference-jobs, .driver-reference-quotes) :is(button,');
    expect(css).not.toContain('.xdrive-driver-workspace :is(button,');
  });

  it('keeps owner availability publication on the owner-driver shell branch', () => {
    const gate = read('app/driver/DriverMasterLayoutGate.tsx');
    const ownerShell = read('app/driver/_components/DriverTopWorkspaceShell.tsx');
    expect(gate).toContain("if(resolveWorkspaceRole(user)==='owner_driver')return <DriverTopWorkspaceShell>");
    expect(gate).toContain('return <ConnectedHerculesWorkspace>{children}</ConnectedHerculesWorkspace>');
    expect(ownerShell).toContain('useDriverAvailabilityPresencePublisher()');
  });
});

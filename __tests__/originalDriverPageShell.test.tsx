import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DriverWorkspaceShell from '../app/driver/_components/DriverWorkspaceShell';
const path = vi.hoisted(() => ({ current: '/driver/profile' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
describe('original Hercules driver page composition', () => {
  beforeEach(() => { path.current = '/driver/profile'; });
  it('uses the full original page instead of a two-column account grid with one child', () => {
    const html = renderToStaticMarkup(<DriverWorkspaceShell subtitle="Manage profile" headerTabs={<nav aria-label="Profile sections">Settings</nav>} headerActions={<button type="button">Save profile</button>} availabilityLabel="Available"><section aria-label="Actual profile">Profile controls</section></DriverWorkspaceShell>);
    expect(html).toContain('max-w-[1600px]');
    expect(html).toContain('px-4 py-6 md:px-8');
    expect(html).toMatch(/<h1[^>]*>Profile<\/h1>/);
    expect(html).toContain('Manage profile');
    expect(html).toContain('Profile sections');
    expect(html).toContain('Save profile');
    expect(html).toContain('Available');
    expect(html).toContain('Actual profile');
    expect(html).not.toContain('driver-account-workspace');
    expect(html).not.toContain('driver-operational-page');
    expect(html).not.toContain('<main');
  });
  it('keeps header-hidden controls and child identity without duplicate heading or wrapper', () => {
    path.current = '/driver/history';
    const html = renderToStaticMarkup(<DriverWorkspaceShell hideHeader headerActions={<button type="button">Refresh diary</button>}><h1>Transport diary</h1></DriverWorkspaceShell>);
    expect(html).toContain('data-hercules-driver-page-tools');
    expect(html).toContain('Refresh diary');
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    expect(html).not.toContain('workspace-list-controls');
  });
  it('preserves deep-link title semantics', () => {
    path.current = '/driver/finance/invoices/abc/edit';
    expect(renderToStaticMarkup(<DriverWorkspaceShell>Editor</DriverWorkspaceShell>)).toMatch(/<h1[^>]*>Edit Invoice<\/h1>/);
  });
});

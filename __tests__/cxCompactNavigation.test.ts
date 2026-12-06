import { describe, expect, it } from 'vitest';
import { compactWorkspaceNav } from '../app/components/workspace/CxCompactNavigation';
import type { WorkspaceNavGroup, WorkspaceNavItem } from '../lib/workspaceRole';

const item = (href: string, label = href): WorkspaceNavItem => ({ id: href, href, label });
const group = (id: string, items: WorkspaceNavItem[]): WorkspaceNavGroup => ({ id, label: id, items });

describe('compact operational navigation', () => {
  it('deduplicates exact destinations and known redirects across primary and More', () => {
    const input = [group('primary', [item('/driver/profile'), item('/driver/directory')]), group('More', [
      item('/driver/account'), item('/driver/account/profile'), item('/driver/directory'), item('/driver/loads/directory'), item('/driver/documents'),
    ])];
    const result = compactWorkspaceNav(input);
    expect(result.map(g => g.items.map(x => x.href))).toEqual([['/driver/profile', '/driver/directory'], ['/driver/documents']]);
    expect(input[1].items).toHaveLength(5);
  });
  it('keeps the only accessible alias, query-specific actions and separate driver registers', () => {
    const input = [group('More', [
      item('/driver/account'), item('/broker/bids'), item('/broker/compare-quotes?loadId=abc'),
      item('/admin/drivers', 'Drivers'), item('/admin/fleet/drivers', 'Drivers'),
    ])];
    const result = compactWorkspaceNav(input)[0].items;
    expect(result.map(x => x.href)).toEqual(input[0].items.map(x => x.href));
    expect(result[3].label).toBe('Drivers');
    expect(result[4].label).toBe('Driver Readiness');
  });
});

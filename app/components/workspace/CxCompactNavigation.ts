import type { WorkspaceNavGroup } from '../../../lib/workspaceRole';
// Only verified unconditional redirect aliases. Distinct routes and query-based actions remain.
const REDIRECT_TARGETS: Readonly<Record<string, string>> = {
  '/admin/operations-centre': '/admin',
  '/admin/returns': '/admin/fleet/returns',
  '/broker/awards': '/broker/jobs',
  '/broker/compare-quotes': '/broker/bids',
  '/customer/awards': '/customer/bookings',
  '/driver/account': '/driver/profile',
  '/driver/account/profile': '/driver/profile',
  '/driver/loads/directory': '/driver/directory',
  '/driver/more': '/driver',
};
export function compactWorkspaceNav(groups: WorkspaceNavGroup[]): WorkspaceNavGroup[] {
  const available = new Set(groups.flatMap(group => group.items.map(item => item.href)));
  const seen = new Set<string>();
  return groups.flatMap(group => {
    const items = group.items.filter(item => {
      const target = REDIRECT_TARGETS[item.href];
      if (target && available.has(target)) return false;
      if (seen.has(item.href)) return false;
      seen.add(item.href);
      return true;
    }).map(item => item.href === '/admin/fleet/drivers' && item.label === 'Drivers' ? { ...item, label: 'Driver Readiness' } : item);
    return items.length ? [{ ...group, items }] : [];
  });
}

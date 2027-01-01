'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search, RefreshCw } from 'lucide-react';
import { useAuth } from '../../components/AuthContext';
import HerculesWorkspaceShell from '../../components/workspace/hercules/workspace-shell';
import { Input } from '../../components/workspace/hercules/original/components/ui/input';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import type { WorkspaceDefinition } from '../../../lib/workspaceRole';
import type { WorkspaceShellFixtureOverrides } from '../../components/workspace/WorkspaceShell';

// Only the existing real platform-owner navigation is used. No prototype actor,
// role switch, mock capability or new permission is introduced by this shell.
export default function SuperAdminHerculesShell({ children, definition }: { children: ReactNode; definition: WorkspaceDefinition; fixtureOverrides?: WorkspaceShellFixtureOverrides }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const authorized = user?.workspaceRole === 'platform_owner';
  const groups = authorized ? definition.nav : [];
  const [query, setQuery] = useState('');
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authorized || !query.trim()) return;
    router.push('/super-admin/search?q=' + encodeURIComponent(query.trim()));
    setQuery('');
  };
  const tools = authorized ? <>
    <form role="search" onSubmit={search} className="hidden items-center gap-2 lg:flex">
      <Input aria-label="Search platform" placeholder="Search platform..." value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" className="w-48" />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Search platform"><Search aria-hidden="true" /></Button>
    </form>
    {pathname === '/super-admin/operations/control-centre' && <Button type="button" variant="secondary" size="sm" onClick={() => window.dispatchEvent(new Event('xdrive-super-admin-refresh-live-data'))}><RefreshCw aria-hidden="true" /><span>Refresh Live Data</span></Button>}
  </> : undefined;
  return <HerculesWorkspaceShell
    role={definition.role} roleLabel={definition.label} companyName="XDrive Logistics"
    account={authorized ? user.email : 'Account details unavailable'} accountStatus={authorized ? user.accountStatus ?? undefined : undefined}
    accountHref={authorized ? '/super-admin/account' : undefined}
    alertsHref={authorized ? '/super-admin/notifications' : undefined} unread={null}
    actions={[]} leadingTools={tools} onNavigate={href => router.push(href)}
    onPrefetch={() => {}} onSignOut={() => window.location.assign('/auth/sign-out')}
    groups={groups} preserveAuthorizedGroups mobileHrefs={['/super-admin','/super-admin/companies','/super-admin/companies/approvals','/super-admin/health']}
    ready={authorized && !isLoading} pathname={pathname} homeHref={definition.homeHref} companyAdminNavigation={false}
  >
    <div className="min-w-0 motion-reduce:[&_*]:transition-none motion-reduce:[&_*]:animate-none pointer-coarse:[&_button]:min-h-11 pointer-coarse:[&_button]:min-w-11 pointer-coarse:[&_select]:min-h-11 pointer-coarse:[&_input:not([type=checkbox]):not([type=radio])]:min-h-11 pointer-coarse:[&_textarea]:min-h-11">{children}</div>
  </HerculesWorkspaceShell>;
}

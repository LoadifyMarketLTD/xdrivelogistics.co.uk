'use client';

// Original src/routes/_app/route.tsx AppLayout: sidebar, top bar, page and
// phone navigation. Each part sits in its own surface so the original
// stylesheet never reaches page content that XDrive owns, such as Post Load
// and Invoice Pro.
import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import AppSidebar from './original/components/console/app-sidebar';
import MobileNav from './original/components/console/mobile-nav';
import TopBar, { type TopBarProps } from './original/components/console/top-bar';
import { SidebarProvider } from './original/components/ui/sidebar';
import type { WorkspaceNavGroup } from '../../../../lib/workspaceRole';
import { herculesActiveHref, herculesCompanyNav, herculesContextLinks, herculesMobileNav, herculesRoleActiveHref, herculesRoleNav } from './app-sidebar-navigation';
import './original/hercules-source-scoped.css';

type Props = Omit<TopBarProps, 'pageTools'> & {
  role: string;
  /** Already filtered by the role's permissions. */
  groups: WorkspaceNavGroup[];
  ready: boolean;
  pathname: string;
  homeHref: string;
  companyAdminNavigation: boolean;
  routeFor?: (href: string) => string;
  children: ReactNode;
};
const Surface = ({ children }: { children: ReactNode }) => <div className="hercules-original-surface" style={{ display: 'contents' }}>{children}</div>;

function Shell({ search, ...p }: Props & { search: string }) {
  const nav = p.companyAdminNavigation ? herculesCompanyNav(p.groups) : herculesRoleNav(p.groups, p.homeHref);
  const active = p.companyAdminNavigation ? herculesActiveHref(p.groups, p.pathname, search) : herculesRoleActiveHref(p.groups, p.pathname, search, p.homeHref);
  const pageTools = p.companyAdminNavigation ? herculesContextLinks(p.groups, p.pathname, search) : [];
  return (
    <SidebarProvider className="flex min-h-svh w-full" data-hercules-shell="true">
      <Surface>
        <AppSidebar groups={nav} activeHref={active} ready={p.ready} homeHref={p.homeHref} roleLabel={p.roleLabel} companyName={p.companyName} onPrefetch={p.onPrefetch} routeFor={p.routeFor} />
      </Surface>
      <div className="relative flex w-full min-w-0 flex-1 flex-col bg-[#F4F6F8]">
        <Surface>
          <TopBar {...p} pageTools={pageTools} />
        </Surface>
        <div className="min-w-0 flex-1 pb-16 md:pb-0">{p.children}</div>
        <Surface>
          <MobileNav items={herculesMobileNav(nav, p.role)} activeHref={active} label={`${p.roleLabel} quick navigation`} routeFor={p.routeFor} />
        </Surface>
      </div>
    </SidebarProvider>
  );
}
function ShellWithSearch(props: Props) {
  return <Shell {...props} search={useSearchParams().toString()} />;
}
/** The query string only decides which link is active, so it must not hold back the page. */
export default function HerculesWorkspaceShell(props: Props) {
  return <Suspense fallback={<Shell {...props} search="" />}><ShellWithSearch {...props} /></Suspense>;
}

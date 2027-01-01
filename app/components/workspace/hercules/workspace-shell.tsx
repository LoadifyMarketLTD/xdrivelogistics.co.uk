'use client';

// Original 4179 src/routes/_app.tsx AppLayout: direct SidebarProvider,
// AppSidebar, SidebarInset, TopBar, page content and MobileNav. XDrive
// supplies authenticated role navigation and real actions, never demo data.
import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import AppSidebar from './original/components/console/app-sidebar';
import MobileNav from './original/components/console/mobile-nav';
import TopBar, { type TopBarProps } from './original/components/console/top-bar';
import { SidebarInset, SidebarProvider } from './original/components/ui/sidebar';
import type { WorkspaceNavGroup } from '../../../../lib/workspaceRole';
import { herculesActiveHref, herculesCompanyNav, herculesContextLinks, herculesMobileNav, herculesRoleActiveHref, herculesRoleNav, herculesRoleContextLinks } from './app-sidebar-navigation';
import './original/hercules-fonts.css';
import './original/hercules-source-scoped.css';
import './original-workspace-accessibility.css';
import { OriginalWorkspaceSurface } from './original-workspace-surface';

type Props = Omit<TopBarProps, 'pageTools'> & {
  role: string;
  /** Already filtered by the role's permissions. */
  groups: WorkspaceNavGroup[];
  ready: boolean;
  pathname: string;
  homeHref: string;
  companyAdminNavigation: boolean;
  routeFor?: (href: string) => string;
  hydrated?: boolean;
  carrierNavigation?: boolean;
  children: ReactNode;
};
function Shell({ search, ...p }: Props & { search: string }) {
  const authorized = p.ready ? p.groups : [];
  const nav = p.companyAdminNavigation ? herculesCompanyNav(authorized) : herculesRoleNav(authorized,p.homeHref,p.role);
  const active = p.companyAdminNavigation ? herculesActiveHref(authorized,p.pathname,search) : herculesRoleActiveHref(authorized,p.pathname,search,p.homeHref,p.role);
  const pageTools = (p.companyAdminNavigation ? herculesContextLinks(authorized,p.pathname,search) : herculesRoleContextLinks(authorized,p.pathname,search,p.homeHref,p.role)).filter(item=>!p.actions.some(action=>action.href===item.href)&&![p.accountHref,p.alertsHref,p.messagesHref].includes(item.href)).map(item=>({...item,href:p.routeFor?p.routeFor(item.href):item.href}));
  const mobile = herculesMobileNav(nav,p.role);
  return (
    <OriginalWorkspaceSurface>
    <div className="hercules-original-surface" style={{ display: 'contents' }}>
      <SidebarProvider data-hercules-shell="true" data-workspace-role={p.role}
        data-hercules-workspace-shell="true" data-hercules-original-sidebar-shell="true"
        data-hydrated={p.hydrated === false ? 'false' : 'true'}
        data-role-ready={p.ready ? 'true' : 'false'}
        data-carrier-nav={p.carrierNavigation ? 'true' : undefined}>
        <AppSidebar groups={nav} activeHref={active} ready={p.ready} homeHref={p.homeHref} roleLabel={p.roleLabel} companyName={p.companyName} onPrefetch={p.onPrefetch} routeFor={p.routeFor} />
        <SidebarInset className="min-w-0 bg-background">
          <TopBar {...p} pageTools={pageTools} actions={p.ready ? p.actions : []}
            alertsHref={p.ready ? p.alertsHref : undefined} messagesHref={p.ready ? p.messagesHref : undefined}
            accountHref={p.ready ? p.accountHref : undefined} leadingTools={p.ready ? p.leadingTools : undefined} />
          {/* SidebarInset already renders the main landmark; no nested shell main. */}
          <div data-hercules-workspace-content="true" className="min-w-0 flex-1 pb-16 md:pb-0">{p.children}</div>
          <MobileNav items={mobile} activeHref={active} label={p.roleLabel + ' quick navigation'} routeFor={p.routeFor} />
        </SidebarInset>
      </SidebarProvider>
    </div>
    </OriginalWorkspaceSurface>
  );
}
function ShellWithSearch(props: Props) {
  return <Shell {...props} search={useSearchParams().toString()} />;
}
/** The query string only decides which link is active, so it must not hold back the page. */
export default function HerculesWorkspaceShell(props: Props) {
  return <Suspense fallback={<Shell {...props} search="" />}><ShellWithSearch {...props} /></Suspense>;
}

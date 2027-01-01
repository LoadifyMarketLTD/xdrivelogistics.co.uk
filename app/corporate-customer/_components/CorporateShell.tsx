'use client';
import type { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import HerculesWorkspaceShell from '../../components/workspace/hercules/workspace-shell';
import { corporateNavigation } from './navigation';
import type { WorkspaceNavGroup } from '../../../lib/workspaceRole';

// Existing corporate route contract, not an original demo role or identity.
const groups: WorkspaceNavGroup[] = [
  { id: 'overview', label: 'Overview', items: corporateNavigation.slice(0, 1).map(([label, href]) => ({ id: 'dashboard', label, href })) },
  { id: 'transport', label: 'Transport', items: corporateNavigation.slice(1, 7).map(([label, href]) => ({ id: href.split('/').pop()!, label, href })) },
  { id: 'account', label: 'Account', items: corporateNavigation.slice(7).map(([label, href]) => ({ id: href.split('/').pop()!, label, href })) },
];

export default function CorporateShell({ children, account }: { children: ReactNode; account?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const preview = pathname.startsWith('/visual-fixture/corporate-customer');
  const routeFor = (href: string) => preview ? '/visual-fixture' + href : href;
  return <HerculesWorkspaceShell
    role="corporate_customer" roleLabel="Corporate Customer" companyName="Managed transport services"
    account={account ?? 'Account details unavailable'} messagesHref={routeFor('/corporate-customer/messages')}
    unread={null} actions={[]} accountHref={routeFor('/corporate-customer/settings')}
    onNavigate={href => router.push(href)} onPrefetch={() => {}}
    onSignOut={() => { if (!preview) window.location.assign('/auth/sign-out'); }}
    groups={groups} preserveAuthorizedGroups mobileHrefs={['/corporate-customer','/corporate-customer/bookings','/corporate-customer/tracking','/corporate-customer/invoices']}
    ready pathname={preview ? pathname.replace('/visual-fixture', '') : pathname} homeHref="/corporate-customer" companyAdminNavigation={false} routeFor={routeFor}
  >
    {children}
  </HerculesWorkspaceShell>;
}

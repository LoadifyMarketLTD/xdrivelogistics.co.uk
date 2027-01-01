'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import Panel from '../../components/workspace/hercules/original/components/panel';

const categories = [
  { label: 'My Profile', href: '/driver/settings?section=overview', slug: 'profile' },
  { label: 'Company Settings', href: '/driver/settings?section=company', slug: 'company' },
  { label: 'Operations', href: '/driver/settings?section=operations', slug: 'operations' },
  { label: 'Security', href: '/driver/settings?section=security', slug: 'security' },
  { label: 'Billing & Membership', href: '/driver/settings/billing', slug: 'billing' },
  { label: 'Legal & Agreements', href: '/driver/account/legal-agreements', slug: 'legal' },
] as const;

/** Keeps the approved account navigation consistent for Owner Driver only. */
export default function OwnerDriverSettingsSectionShell({
  active, children,
}: { active: 'legal' | 'billing'; children: ReactNode }) {
  const { user } = useAuth();
  if (resolveWorkspaceRole(user) !== 'owner_driver') return <>{children}</>;
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]" data-owner-settings="true">
      <aside aria-label="Owner Driver account settings"><Panel bodyClassName="flex flex-col gap-1 p-3">
        <div className="flex flex-col gap-1 px-3 pb-3 text-sm [&>span]:text-muted-foreground">
          <strong>Account settings</strong>
          <span>Owner Driver</span>
        </div>
        {categories.map(item => (
          <Link key={item.slug} href={item.href}
            className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground" data-active={active === item.slug ? 'true' : 'false'}
            aria-current={active === item.slug ? 'page' : undefined}>
            {item.label}
          </Link>
        ))}
      </Panel></aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}

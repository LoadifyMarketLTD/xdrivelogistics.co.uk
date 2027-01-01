'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../components/AuthContext';

const LEGAL_AGREEMENTS_HREF = '/driver/account/legal-agreements';

const ACCOUNT_SECTIONS = [
  { label: 'Profile', href: '/driver/profile' },
  { label: 'Vehicle', href: '/driver/vehicles' },
  { label: 'Documents', href: '/driver/documents' },
  { label: 'Finance', href: '/driver/finance' },
  { label: 'Legal & Agreements', href: LEGAL_AGREEMENTS_HREF },
  { label: 'Messages', href: '/driver/messages' },
  { label: 'Notifications', href: '/driver/notifications' },
  { label: 'Load Alerts', href: '/driver/load-alerts' },
  { label: 'Security', href: '/driver/change-password' },
  { label: 'Event Log', href: '/driver/event-log' },
] as const;

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === '/driver/profile' && pathname === '/driver/account') return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AccountSectionNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const canSeeContractualHistory = user?.ownerDriverWorkspace === true || user?.workspaceRole === 'owner_driver';
  const sections = ACCOUNT_SECTIONS.filter(
    (section) => section.href !== LEGAL_AGREEMENTS_HREF || canSeeContractualHistory,
  );

  return (
    <nav className="min-w-0 rounded-xl border bg-card p-3" aria-label="Account sections">
      <div className="mb-2 px-3 text-sm font-semibold">Account</div>
      <div className="flex flex-wrap gap-1">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            data-active={isActive(pathname, section.href) ? 'true' : 'false'}
            aria-current={isActive(pathname, section.href) ? 'page' : undefined}
          >
            {section.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

import type { ReactNode } from 'react';
import ShipperRouteTabs from '@/app/broker/ShipperRouteTabs';

export default function CustomerSettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShipperRouteTabs
        ariaLabel="Account settings"
        items={[
          { href: '/customer/settings', label: 'Settings' },
          { href: '/customer/account/legal-agreements', label: 'Legal & Agreements' },
        ]}> {children}</ShipperRouteTabs>
    </>
  );
}

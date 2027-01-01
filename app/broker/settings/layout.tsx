import type { ReactNode } from 'react';
import ShipperRouteTabs from '@/app/broker/ShipperRouteTabs';

export default function BrokerSettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShipperRouteTabs
        ariaLabel="Account settings"
        items={[
          { href: '/broker/settings', label: 'Settings' },
          { href: '/broker/account/legal-agreements', label: 'Legal & Agreements' },
        ]}> {children}</ShipperRouteTabs>
    </>
  );
}

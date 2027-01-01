import type { ReactNode } from 'react';
import ShipperRouteTabs from '@/app/broker/ShipperRouteTabs';

export default function CustomerNetworkLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShipperRouteTabs
        ariaLabel="Customer network views"
        items={[
          { href: '/customer/network', label: 'Companies' },
          { href: '/customer/network/directory', label: 'Directory' },
        ]}
        note="Companies = your relationships · Directory = XDrive member network"> {children}</ShipperRouteTabs>
    </>
  );
}

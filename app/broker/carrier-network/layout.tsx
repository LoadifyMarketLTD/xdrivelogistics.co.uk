import type { ReactNode } from 'react';
import ShipperRouteTabs from '@/app/broker/ShipperRouteTabs';

export default function BrokerCarrierNetworkLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShipperRouteTabs
        ariaLabel="Broker carrier network views"
        items={[
          { href: '/broker/carrier-network', label: 'Carriers' },
          { href: '/broker/carrier-network/directory', label: 'Directory' },
        ]}
        note="Carriers = broker relationships · Directory = XDrive member network"> {children}</ShipperRouteTabs>
    </>
  );
}

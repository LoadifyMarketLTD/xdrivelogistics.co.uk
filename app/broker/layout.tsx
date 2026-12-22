import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import ConnectedHerculesWorkspace from '../components/workspace/hercules/connected-workspace';

// Protected workspace documents receive a per-request CSP nonce from middleware.
// Force dynamic rendering so hard reloads and deep links receive matching nonces.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Broker Workspace | XDrive Logistics',
  description: 'Customer load management, carrier sourcing, awards, POD and broker finance.',
  robots: { index: false, follow: false },
};

export default function BrokerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="xdrive-workspace-visual xdrive-workspace-measured xdrive-operational-top-workspace xdrive-canonical-workspace xdrive-carrier-workspace xdrive-broker-workspace">
      <ConnectedHerculesWorkspace forcedRole="broker">{children}</ConnectedHerculesWorkspace>
    </div>
  );
}

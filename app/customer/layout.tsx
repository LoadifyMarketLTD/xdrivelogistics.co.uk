import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import ProtectedRoute from '../components/ProtectedRoute';
import ConnectedHerculesWorkspace from '../components/workspace/hercules/connected-workspace';

// Protected workspace documents receive a per-request CSP nonce from middleware.
// Force dynamic rendering so hard reloads and deep links receive matching nonces.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Customer Workspace | XDrive Logistics',
  description: 'Post, award and track customer transport.',
  robots: { index: false, follow: false },
};

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={['customer']}>
      <ConnectedHerculesWorkspace forcedRole="customer">{children}</ConnectedHerculesWorkspace>
    </ProtectedRoute>
  );
}

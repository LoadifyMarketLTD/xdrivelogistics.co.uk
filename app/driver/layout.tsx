import '../../public/brand/xdrive-typography-v1.css';
import '../../public/brand/xdrive-colour-system-v1.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import ProtectedRoute from '../components/ProtectedRoute';
import MobileDriverWorkspaceRedirect from './MobileDriverWorkspaceRedirect';
import DriverMasterLayoutGate from './DriverMasterLayoutGate';
import '../components/workspace/workspace-light-guard.css';
import './driver-operational.css';
import './driver-live-availability.css';
import './driver-account.css';
import './driver-page-width-fix.css';
import './driver-mobile-readability-blueprint.css';

// Protected workspace documents receive a per-request CSP nonce from middleware.
// Force dynamic rendering so hard reloads and deep links receive matching nonces.
export const dynamic = 'force-dynamic';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B2F6B' };
export const metadata: Metadata = {
  title: 'Driver Workspace | XDrive Logistics',
  description: 'Assigned work, availability, vehicle, documents and POD.',
  robots: { index: false, follow: false },
};

export default function DriverLayout({ children }: { children: ReactNode }) {
  return (
    <div className="xdrive-workspace-visual xdrive-workspace-measured xdrive-operational-top-workspace xdrive-carrier-workspace xdrive-driver-workspace xdrive-canonical-workspace">
      <ProtectedRoute allowedRoles={['driver', 'company_admin', 'company_staff']}>
        <MobileDriverWorkspaceRedirect><DriverMasterLayoutGate>{children}</DriverMasterLayoutGate></MobileDriverWorkspaceRedirect>
      </ProtectedRoute>
    </div>
  );
}

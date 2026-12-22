'use client';

import ProtectedRoute from '../../components/ProtectedRoute';
import DriverWorkspaceShell from '../_components/DriverWorkspaceShell';
import DriverIntegratedNav from '../_components/DriverIntegratedNav';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import LoadAlertSettings from '../../components/workspace/hercules/original/routes/_app/-components/load-alert-settings';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';

export default function DriverLoadAlertsPage() {
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <DriverWorkspaceShell hideHeader>
        <div className="hercules-original-surface">
          <PageContainer>
            <PageHeader
              eyebrow="Account"
              title="Load Alerts"
              description="Choose which posted loads reach you, and how."
              toolbar={<DriverIntegratedNav label="Load tools" items={[{ href: '/driver/loads', label: 'Loads' }, { href: '/driver/load-alerts', label: 'Matching & Alerts' }]} />}
            />
            <LoadAlertSettings />
          </PageContainer>
        </div>
      </DriverWorkspaceShell>
    </ProtectedRoute>
  );
}

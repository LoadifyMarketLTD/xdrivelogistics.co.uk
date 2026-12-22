'use client';

import IntegrationsPage from '../../components/workspace/hercules/original/routes/_app/integrations';
import '../../components/workspace/hercules/original/hercules-source-scoped.css';
import { useAuth } from '../../components/AuthContext';
import { useIntegrationStatus } from '../../components/workspace/useIntegrationStatus';

/** Company owner and administrator only; the route map and the API both enforce it. */
export default function Page() {
  const { user } = useAuth();
  return (
    <div className="hercules-original-surface" data-hercules-integrations>
      <IntegrationsPage {...useIntegrationStatus(user?.companyId)} />
    </div>
  );
}

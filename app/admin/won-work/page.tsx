'use client';

import { useAuth } from '../../components/AuthContext';
import ProtectedRoute from '../../components/ProtectedRoute';
import CompanyMarketplaceExchange from '../../components/workspace/CompanyMarketplaceExchange';

export default function WonWorkPage() {
  const { user } = useAuth();
  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      <CompanyMarketplaceExchange key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')} initialTab="won" />
    </ProtectedRoute>
  );
}

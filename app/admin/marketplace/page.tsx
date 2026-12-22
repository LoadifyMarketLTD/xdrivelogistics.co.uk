'use client';

import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import CompanyAdminMarketplace from '../../components/workspace/CompanyAdminMarketplace';

export default function MarketplacePage() {
  const { user } = useAuth();
  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      <CompanyAdminMarketplace key={(user?.id??"unknown")+":"+(user?.companyId??"unknown")}/>
    </ProtectedRoute>
  );
}

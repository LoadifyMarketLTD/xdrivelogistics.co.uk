'use client';

import { useAuth } from '../../components/AuthContext';
import ProtectedRoute from '../../components/ProtectedRoute';
import CompanyWonWork from '../../components/workspace/CompanyWonWork';

export default function WonWorkPage() {
  const { user } = useAuth();
  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      <CompanyWonWork key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')} />
    </ProtectedRoute>
  );
}

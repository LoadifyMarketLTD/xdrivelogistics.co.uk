'use client';

import ProtectedRoute from '../../components/ProtectedRoute';
import CompanyExchangeQuotes from '../../components/workspace/CompanyExchangeQuotes';

export default function ExchangePage() {
  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      <CompanyExchangeQuotes />
    </ProtectedRoute>
  );
}

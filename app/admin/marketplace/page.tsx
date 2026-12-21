'use client';

import ProtectedRoute from '../../components/ProtectedRoute';
import dynamic from 'next/dynamic';
import { useAuth } from '../../components/AuthContext';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';
import CompanyAdminMarketplace from '../../components/workspace/CompanyAdminMarketplace';
const OtherMarketplace = dynamic(() => import('../../components/workspace/CompanyMarketplaceExchange'));

export default function MarketplacePage() {
  const { user } = useAuth();
  const role=user?.workspaceRole??resolveWorkspaceRole(user);
  return (
    <ProtectedRoute allowedRoles={['owner', 'company_admin', 'company_staff']}>
      {role==="company_admin"?<CompanyAdminMarketplace key={(user?.id??"unknown")+":"+(user?.companyId??"unknown")}/>:<OtherMarketplace/>}
    </ProtectedRoute>
  );
}

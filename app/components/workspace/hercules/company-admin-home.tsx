'use client';

import Link from 'next/link';
import { buttonVariants } from './original/components/ui/button';
import { Plus } from 'lucide-react';
import { isCapabilityAllowedForPath } from '../../../../lib/roleCapabilities';
import { useAuth } from '../../AuthContext';
import { useCompanyWorkspaceData } from '../useCompanyWorkspaceData';
import CompanyDashboard from './company';

/** Exclusive Company Admin /admin dashboard; existing route and data authorities stay unchanged. */
export default function HerculesCompanyAdminHome() {
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const context = user ? {
    membershipId: user.membershipId, membershipRole: user.membershipRole,
    financeAccess: user.financeAccess, rawRole: user.rawRole, workspaceRole: 'company_admin' as const,
    driverId: user.driverId, canCommercialBid: user.canCommercialBid, driverStatus: user.driverStatus,
    appAccess: user.appAccess, accountStatus: user.accountStatus, companyStatus: user.companyStatus,
    ownerDriverWorkspace: user.ownerDriverWorkspace, ownerDriverExecutionMode: user.ownerDriverExecutionMode,
    canAccessDriverMode: user.canAccessDriverMode,
  } : {};
  const canPost = !!user && isCapabilityAllowedForPath('/admin/post-load', user.role === 'guest' ? null : user.role, context);
  return <CompanyDashboard key={(user?.id ?? 'unresolved') + ':' + (data.companyId ?? 'unresolved')} data={data}
    headerActions={canPost ? <Link href="/admin/post-load" className={buttonVariants()}><Plus className="size-4" aria-hidden="true"/>Post load</Link> : undefined}/>;
}

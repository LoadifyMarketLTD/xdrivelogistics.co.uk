'use client';

import Link from 'next/link';
import { buttonVariants } from '../../components/workspace/hercules/original/components/ui/button';
import { Plus } from 'lucide-react';
import { isCapabilityAllowedForPath } from '../../../lib/roleCapabilities';
import { useAuth } from '../../components/AuthContext';
import { useCompanyWorkspaceData } from '../../components/workspace/useCompanyWorkspaceData';
import CompanyDashboard from './CompanyDashboard';
import CompanyOwnerReporting from '../../components/workspace/hercules/company-owner-reporting';
import { resolveWorkspaceRole } from '../../../lib/workspaceRole';

/** Original company /admin dashboard for company admins, company owners and carrier admins. Owners keep their reporting below it. */
export default function HerculesCompanyAdminHome() {
  const { user } = useAuth();
  const data = useCompanyWorkspaceData();
  const workspaceRole = user?.workspaceRole ?? resolveWorkspaceRole(user);
  const context = user ? {
    membershipId: user.membershipId, membershipRole: user.membershipRole,
    financeAccess: user.financeAccess, rawRole: user.rawRole, workspaceRole,
    driverId: user.driverId, canCommercialBid: user.canCommercialBid, driverStatus: user.driverStatus,
    appAccess: user.appAccess, accountStatus: user.accountStatus, companyStatus: user.companyStatus,
    ownerDriverWorkspace: user.ownerDriverWorkspace, ownerDriverExecutionMode: user.ownerDriverExecutionMode,
    canAccessDriverMode: user.canAccessDriverMode,
  } : {};
  const canPost = !!user && isCapabilityAllowedForPath('/admin/post-load', user.role === 'guest' ? null : user.role, context);
  return <><CompanyDashboard key={(user?.id ?? 'unresolved') + ':' + (data.companyId ?? 'unresolved')} data={data}
    headerActions={canPost ? <Link href="/admin/post-load" className={buttonVariants()}><Plus className="size-4" aria-hidden="true"/>Post load</Link> : undefined}/>
    {workspaceRole === 'company_admin' ? null : <CompanyOwnerReporting data={data}/>}</>;
}

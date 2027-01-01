'use client';

import PageHeader from '../../components/workspace/hercules/original/components/page-header';
import Panel from '../../components/workspace/hercules/original/components/panel';

import Link from 'next/link';
import ProtectedRoute from '../../components/ProtectedRoute';
import { useAuth } from '../../components/AuthContext';
import { isRoleAllowedForPath, mapAppRole } from '../../../lib/authRole';
import PageContainer from '../../components/workspace/hercules/original/components/page-container';

const tools=[
 {href:'/driver/loads',title:'Freight Marketplace',description:'Find and quote on current authorised loads.'},
 {href:'/driver/directory',title:'Directory',description:'Search genuine members and your saved network.'},
 {href:'/driver/availability',title:'Live Availability',description:'Manage the visibility of your real availability.'},
 {href:'/driver/returns',title:'Return Journeys',description:'Browse and maintain opportunities for return trips.'},
 {href:'/driver/messages',title:'Messages',description:'Read and respond to your authenticated conversations.'},
 {href:'/driver/reports',title:'Reports',description:'View company-scoped operational performance and available finance totals.'},
] as const;

export default function DriverNetworkToolsPage(){
 const {user}=useAuth();
 const visibleTools=user?tools.filter(tool=>isRoleAllowedForPath(tool.href,mapAppRole(user.role),{
  canAccessDriverMode:user.canAccessDriverMode===true, membershipRole:user.membershipRole??null, financeAccess:user.financeAccess??null,
  ownerDriverWorkspace:user.ownerDriverWorkspace===true, ownerDriverExecutionMode:user.ownerDriverExecutionMode===true,
  rawRole:user.rawRole??null, workspaceRole:user.workspaceRole??null, driverId:user.driverId??null, canCommercialBid:user.canCommercialBid,
  driverStatus:user.driverStatus??null, appAccess:user.appAccess, accountStatus:user.accountStatus??null, companyStatus:user.companyStatus??null,
 })):[];
 return <ProtectedRoute allowedRoles={['driver']}>
  <PageContainer>
   <section className="space-y-4" aria-label="Network and operational tools">
    <PageHeader title="Network &amp; Tools" description="Authenticated entry points for your freight network and driver operations." />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
     {visibleTools.map(tool=><Panel key={tool.href} title={tool.title} bodyClassName="space-y-3 p-4">
      <p className="text-sm text-muted-foreground">{tool.description}</p><Link className="text-sm font-semibold text-primary hover:underline" href={tool.href}>Open {tool.title}</Link>
     </Panel>)}
    </div>
   </section>
  </PageContainer>
 </ProtectedRoute>;
}

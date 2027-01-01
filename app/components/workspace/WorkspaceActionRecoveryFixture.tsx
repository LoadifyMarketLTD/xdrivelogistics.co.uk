'use client';
import {useContext,useEffect,useMemo,useState} from 'react';
import {AppRouterContext} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {PathnameContext,SearchParamsContext} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import ConnectedHerculesWorkspace from './hercules/connected-workspace';
import DriverWorkspaceShell from '../../driver/_components/DriverWorkspaceShell';
import {PageFrame,PageHeader} from './WorkspaceUI';
import LoadPostingForm from './LoadPostingForm';
import FinanceStatementsPage from '../../admin/finance/statements/page';
import BulkBookingImport from './BulkBookingImport';
import VehicleReadinessRecovery from './VehicleReadinessRecovery';
import CompanyAdminMarketplace from './CompanyAdminMarketplace';
import {useAuth} from '../AuthContext';
import dynamic from 'next/dynamic';
const OriginalAdminJobsFixture=dynamic(()=>import('../../admin/jobs/page'),{ssr:false});
const OriginalBrokerJobsFixture=dynamic(()=>import('../../broker/jobs/page'),{ssr:false});
const OriginalCustomerBookingsFixture=dynamic(()=>import('../../customer/bookings/page'),{ssr:false});
const OriginalDriverJobsFixture=dynamic(()=>import('../../driver/jobs/page'),{ssr:false});
const OriginalAdminDiaryFixture=dynamic(()=>import('../../admin/diary/page'),{ssr:false});
const OriginalBrokerDiaryFixture=dynamic(()=>import('../../broker/diary/page'),{ssr:false});
const OriginalCustomerDiaryFixture=dynamic(()=>import('../../customer/diary/page'),{ssr:false});
const roots={carrier:'/admin',customer:'/customer',broker:'/broker',owner:'/driver',driver:'/driver',dispatcher:'/admin',fleet:'/admin'} as const;
const roles={carrier:'company_owner',customer:'customer',broker:'broker',owner:'owner_driver',driver:'driver',dispatcher:'dispatcher',fleet:'fleet_manager'} as const;
export default function WorkspaceActionRecoveryFixture({role,screen,documentType}:{role:keyof typeof roots;screen:string;documentType?:string}){
 const actual=useContext(AppRouterContext);const {user}=useAuth();
 // Next's AppRouterContext can be absent during server rendering of this test-only
 // fixture but present on the first client render. Delay the provider tree until
 // after hydration so the server/client initial markup stays identical.
 const [mounted,setMounted]=useState(false);
 useEffect(()=>{setMounted(true);},[]);
 const actualScreen=screen==='original-jobs'?(role==='customer'?'bookings':'jobs'):screen==='original-diary'?'diary':screen;
 const [path,setPath]=useState(roots[role]+'/'+actualScreen);const [target,setTarget]=useState('');
 const router=useMemo(()=>actual?{...actual,push:(href:string)=>{setTarget(href);setPath(href);},replace:(href:string)=>{setTarget(href);setPath(href);}}:null,[actual]);
 const params=useMemo(()=>new URLSearchParams(documentType?'document='+documentType:''),[documentType]);
 if(!mounted||!router)return null;
 const postLoad = role==='owner'
  ? <DriverWorkspaceShell personaLabel="Owner driver workspace" subtitle="Create transport work"><LoadPostingForm mode="owner" /></DriverWorkspaceShell>
  : <PageFrame><PageHeader eyebrow="Transport work" title="Post Load" description="Create transport work"/><LoadPostingForm mode={role==='carrier'||role==='dispatcher'||role==='fleet'?'admin':role==='driver'?'owner':role as 'customer'|'broker'} /></PageFrame>;
 return <AppRouterContext.Provider value={router}><PathnameContext.Provider value={path}><SearchParamsContext.Provider value={params}>
  <ConnectedHerculesWorkspace forcedRole={roles[role]}>
   <p>LOCAL TEST DATA - no production actions</p><output hidden data-testid="fixture-user">{user?.companyId}</output><output hidden data-testid="navigation-target">{target}</output>
   {screen==='original-jobs'?(role==='customer'?<OriginalCustomerBookingsFixture/>:role==='broker'?<OriginalBrokerJobsFixture/>:role==='driver'||role==='owner'?<OriginalDriverJobsFixture/>:<OriginalAdminJobsFixture/>):screen==='original-diary'?(role==='customer'?<OriginalCustomerDiaryFixture/>:role==='broker'?<OriginalBrokerDiaryFixture/>:<OriginalAdminDiaryFixture/>):screen==='finance/statements'&&role==='carrier'?<FinanceStatementsPage/>:screen==='bulk-import'&&role==='carrier'?<BulkBookingImport mode='admin'/>:screen==='post-load'?postLoad:screen==='vehicle-readiness'?<VehicleReadinessRecovery/>:screen==='quotes'?<CompanyAdminMarketplace/>:<h1>Account recovery</h1>}
  </ConnectedHerculesWorkspace>
 </SearchParamsContext.Provider></PathnameContext.Provider></AppRouterContext.Provider>;
}

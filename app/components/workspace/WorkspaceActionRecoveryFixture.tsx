'use client';
import {useContext,useEffect,useMemo,useState} from 'react';
import {AppRouterContext} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {PathnameContext,SearchParamsContext} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import ConnectedHerculesWorkspace from './hercules/connected-workspace';
import {ActionButton,PageFrame,PageHeader,WorkspaceDialog} from './WorkspaceUI';
import LoadPostingForm from './LoadPostingForm';
import FinanceStatementsPage from '../../admin/finance/statements/page';
import BulkBookingImport from './BulkBookingImport';
import VehicleReadinessRecovery from './VehicleReadinessRecovery';
import CompanyAdminMarketplace from './CompanyAdminMarketplace';
import {useAuth} from '../AuthContext';
import dynamic from 'next/dynamic';
import OriginalCoreScreensFixture,{originalCoreScreens,driverOriginalCoreRoutes} from './OriginalCoreScreensFixture';
const OriginalAdminDashboardFixture=dynamic(()=>import('../../admin/page'),{ssr:false});
const OriginalBrokerDashboardFixture=dynamic(()=>import('../../broker/page'),{ssr:false});
const OriginalCustomerDashboardFixture=dynamic(()=>import('../../customer/page'),{ssr:false});
const OriginalDriverDashboardFixture=dynamic(()=>import('../../driver/page'),{ssr:false});
const OriginalDriverJobDetailFixture=dynamic(()=>import('./DriverJobExecutionPage'),{ssr:false});
const OriginalDriverMarketplaceFixture=dynamic(()=>import('../../driver/loads/page'),{ssr:false});
const OriginalAdvancedRadarFixture=dynamic(()=>import('../../driver/_components/DriverMarketplaceRadarMap'),{ssr:false});
const detailFixtureId='55555555-5555-4555-8555-555555555555';
const OriginalAdminJobsFixture=dynamic(()=>import('../../admin/jobs/page'),{ssr:false});
const OriginalBrokerJobsFixture=dynamic(()=>import('../../broker/jobs/page'),{ssr:false});
const OriginalCustomerBookingsFixture=dynamic(()=>import('../../customer/bookings/page'),{ssr:false});
const OriginalDriverJobsFixture=dynamic(()=>import('../../driver/jobs/page'),{ssr:false});
const OriginalAdminDiaryFixture=dynamic(()=>import('../../admin/diary/page'),{ssr:false});
const OriginalBrokerDiaryFixture=dynamic(()=>import('../../broker/diary/page'),{ssr:false});
const OriginalCustomerDiaryFixture=dynamic(()=>import('../../customer/diary/page'),{ssr:false});
const roots={carrier:'/admin',customer:'/customer',broker:'/broker',owner:'/driver',driver:'/driver',dispatcher:'/admin',fleet:'/admin','company-admin':'/admin'} as const;
const roles={carrier:'company_owner',customer:'customer',broker:'broker',owner:'owner_driver',driver:'driver',dispatcher:'dispatcher',fleet:'fleet_manager','company-admin':'company_admin'} as const;
export default function WorkspaceActionRecoveryFixture({role,screen,documentType}:{role:keyof typeof roots;screen:string;documentType?:string}){
 const actual=useContext(AppRouterContext);const {user}=useAuth();
 // Next's AppRouterContext can be absent during server rendering of this test-only
 // fixture but present on the first client render. Delay the provider tree until
 // after hydration so the server/client initial markup stays identical.
 const [mounted,setMounted]=useState(false);
 const [dialogOpen,setDialogOpen]=useState(false),[dialogLocked,setDialogLocked]=useState(false);
 const [dismissals,setDismissals]=useState(0),[confirmations,setConfirmations]=useState(0);
 useEffect(()=>{setMounted(true);},[]);
 const isCoreScreen=originalCoreScreens.includes(screen as typeof originalCoreScreens[number]);
 const actualScreen=screen==='original-my-loads'?(role==='company-admin'?'jobs':'loads'):screen==='original-jobs'?(role==='customer'?'bookings':'jobs'):screen==='original-diary'?'diary':screen==='original-finance'&&role==='customer'?'invoices':screen in driverOriginalCoreRoutes?driverOriginalCoreRoutes[screen as keyof typeof driverOriginalCoreRoutes]:isCoreScreen?screen.slice('original-'.length):screen;
 const [path,setPath]=useState(screen==='original-dashboard'?roots[role]:screen==='original-job-detail'?'/driver/jobs/'+detailFixtureId:screen==='original-marketplace'?'/driver/loads':roots[role]+'/'+actualScreen);const [target,setTarget]=useState('');
 const router=useMemo(()=>actual?{...actual,push:(href:string)=>{setTarget(href);setPath(href);},replace:(href:string)=>{setTarget(href);setPath(href);}}:null,[actual]);
 const params=useMemo(()=>new URLSearchParams(screen==='original-my-loads'&&role==='company-admin'?'view=my-loads':documentType?'document='+documentType:''),[documentType,screen,role]);
 if(!mounted||!router)return null;
 const postLoad = role==='owner'
  ? <PageFrame><PageHeader eyebrow="Owner Driver workspace" title="Post Load" description="Create transport work"/><LoadPostingForm mode="owner" /></PageFrame>
  : <PageFrame><PageHeader eyebrow="Transport work" title="Post Load" description="Create transport work"/><LoadPostingForm mode={role==='carrier'||role==='dispatcher'||role==='fleet'||role==='company-admin'?'admin':role==='driver'?'owner':role as 'customer'|'broker'} /></PageFrame>;
 return <AppRouterContext.Provider value={router}><PathnameContext.Provider value={path}><SearchParamsContext.Provider value={params}>
  <ConnectedHerculesWorkspace forcedRole={roles[role]} companyAdminSidebar={roots[role]==='/admin'}>
   <p>LOCAL TEST DATA - no production actions</p><output hidden data-testid="fixture-user">{user?.companyId}</output><output hidden data-testid="navigation-target">{target}</output>
   {screen==='original-job-detail'?<OriginalDriverJobDetailFixture jobId={detailFixtureId}/>:screen==='original-marketplace'?<OriginalDriverMarketplaceFixture/>:screen==='original-advanced-radar'?<OriginalAdvancedRadarFixture loads={[{id:detailFixtureId,pickupLabel:'Fixture Blackburn',pickupPostcode:'BB1',deliveryLabel:'Fixture Leeds',deliveryPostcode:'LS1',vehicleLabel:'Luton',posterName:'Fixture member',pickupAt:null,postedAt:null},{id:'66666666-6666-4666-8666-666666666666',pickupLabel:'Fixture unmapped',pickupPostcode:'ZZ9',deliveryLabel:'Fixture Leeds',deliveryPostcode:'LS1',vehicleLabel:'Luton',posterName:'Fixture member',pickupAt:null,postedAt:null}]}/>:screen==='original-dashboard'?(role==='owner'||role==='driver'?<OriginalDriverDashboardFixture/>:role==='broker'?<OriginalBrokerDashboardFixture/>:role==='customer'?<OriginalCustomerDashboardFixture/>:<OriginalAdminDashboardFixture/>):isCoreScreen?<OriginalCoreScreensFixture role={role} screen={screen as typeof originalCoreScreens[number]}/>:screen==='dialog'?<PageFrame><PageHeader title="Local dialog verification"/><div className="flex flex-wrap gap-2"><ActionButton onClick={()=>{setDialogLocked(false);setDialogOpen(true)}}>Open dialog</ActionButton><ActionButton onClick={()=>{setDialogLocked(true);setDialogOpen(true)}}>Open locked dialog</ActionButton></div><output data-testid="dialog-dismissals">{dismissals}</output><output data-testid="dialog-confirmations">{confirmations}</output>{dialogOpen&&<WorkspaceDialog ariaLabel="Fixture confirmation" title="Fixture confirmation" description="Local only, no business changes" subheader={<span>Fixture subheader</span>} footerLeading={<span>Fixture footer</span>} onDismiss={()=>{setDismissals(v=>v+1);setDialogOpen(false)}} dismissDisabled={dialogLocked} actions={<ActionButton onClick={()=>{setConfirmations(v=>v+1);setDialogOpen(false)}}>Confirm fixture</ActionButton>}><label>Fixture input<input aria-label="Fixture input"/></label></WorkspaceDialog>}</PageFrame>:screen==='original-jobs'?(role==='customer'?<OriginalCustomerBookingsFixture/>:role==='broker'?<OriginalBrokerJobsFixture/>:role==='driver'||role==='owner'?<OriginalDriverJobsFixture/>:<OriginalAdminJobsFixture/>):screen==='original-diary'?(role==='customer'?<OriginalCustomerDiaryFixture/>:role==='broker'?<OriginalBrokerDiaryFixture/>:<OriginalAdminDiaryFixture/>):screen==='finance/statements'&&role==='carrier'?<FinanceStatementsPage/>:screen==='bulk-import'&&role==='carrier'?<BulkBookingImport mode='admin'/>:screen==='post-load'?postLoad:screen==='vehicle-readiness'?<VehicleReadinessRecovery/>:screen==='quotes'?<CompanyAdminMarketplace/>:<h1>Account recovery</h1>}
  </ConnectedHerculesWorkspace>
 </SearchParamsContext.Provider></PathnameContext.Provider></AppRouterContext.Provider>;
}

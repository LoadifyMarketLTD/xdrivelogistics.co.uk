'use client';
import dynamic from 'next/dynamic';

// Only reachable through the existing guarded local test route; these are the
// actual workspace entries, not replacement UI or simulated business actions.
const AdminSettings = dynamic(() => import('../../admin/settings/page'), {ssr:false});
const BrokerSettings = dynamic(() => import('../../broker/settings/page'), {ssr:false});
const CustomerSettings=dynamic(() => import('../../customer/settings/page'),{ssr:false});
const DriverSettings=dynamic(() => import('../../driver/settings/page'),{ssr:false});
const AdminPost=dynamic(() => import('../../admin/post-load/page'),{ssr:false});
const BrokerPost=dynamic(() => import('../../broker/post-load/page'),{ssr:false});
const CustomerPost=dynamic(() => import('../../customer/post-load/page'),{ssr:false});
const DriverPost=dynamic(() => import('../../driver/post-load/page'),{ssr:false});
const AdminFinance=dynamic(() => import('../../admin/finance/page'),{ssr:false});
const BrokerFinance=dynamic(() => import('../../broker/finance/page'),{ssr:false});
const CustomerFinance=dynamic(() => import('../../customer/invoices/page'),{ssr:false});
const DriverNetwork=dynamic(() => import('../../driver/network/page'),{ssr:false});
const AdminInvoices=dynamic(() => import('../../admin/invoices/page'),{ssr:false});
const AdminLoads=dynamic(()=>import('../../admin/jobs/page'),{ssr:false});
const BrokerLoads=dynamic(()=>import('../../broker/loads/page'),{ssr:false});
const CustomerLoads=dynamic(()=>import('../../customer/loads/page'),{ssr:false});
const DriverLoadAlerts=dynamic(()=>import('../../driver/load-alerts/page'),{ssr:false});
const DriverFinance=dynamic(()=>import('../../driver/finance/page'),{ssr:false});
const DriverDocuments=dynamic(()=>import('../../driver/documents/page'),{ssr:false});
const DriverAvailability=dynamic(()=>import('../../driver/availability/page'),{ssr:false});
const DriverPostedLoads=dynamic(()=>import('../../driver/posted-loads/page'),{ssr:false});
const DriverQuotes=dynamic(()=>import('../../driver/quotes/page'),{ssr:false});
const DriverFreightVision=dynamic(()=>import('../../driver/freight-vision/page'),{ssr:false});
const DriverFleet=dynamic(()=>import('../../driver/fleet/page'),{ssr:false});
const DriverReports=dynamic(()=>import('../../driver/reports/page'),{ssr:false});
const DriverHistory=dynamic(()=>import('../../driver/history/page'),{ssr:false});
const DriverLoadSearch=dynamic(()=>import('../../driver/loads/search/page'),{ssr:false});
export const driverOriginalCoreRoutes={"original-driver-alerts":"load-alerts","original-driver-finance":"finance","original-driver-documents":"documents","original-driver-availability":"availability","original-driver-posted-loads":"posted-loads","original-driver-quotes":"quotes","original-driver-freight-vision":"freight-vision","original-driver-fleet":"fleet","original-driver-reports":"reports","original-driver-history":"history","original-driver-load-search":"loads/search"} as const;
export const originalCoreScreens=['original-settings','original-post-load','original-finance','original-network','original-invoices','original-my-loads',...(Object.keys(driverOriginalCoreRoutes) as Array<keyof typeof driverOriginalCoreRoutes>)] as const;
type CoreScreen=typeof originalCoreScreens[number];
type Role='carrier'|'company-admin'|'fleet'|'dispatcher'|'owner'|'driver'|'broker'|'customer';
export default function OriginalCoreScreensFixture({role,screen}:{role:Role;screen:CoreScreen}) {
 if(screen==='original-driver-alerts')return <DriverLoadAlerts/>;
 if(screen==='original-driver-finance')return <DriverFinance/>;
 if(screen==='original-driver-documents')return <DriverDocuments/>;
 if(screen==='original-driver-availability')return <DriverAvailability/>;
 if(screen==='original-driver-posted-loads')return <DriverPostedLoads/>;
 if(screen==='original-driver-quotes')return <DriverQuotes/>;
 if(screen==='original-driver-freight-vision')return <DriverFreightVision/>;
 if(screen==='original-driver-fleet')return <DriverFleet/>;
 if(screen==='original-driver-reports')return <DriverReports/>;
 if(screen==='original-driver-history')return <DriverHistory/>;
 if(screen==='original-driver-load-search')return <DriverLoadSearch/>;
 if(screen==='original-settings')return role==='broker'?<BrokerSettings/>:role==='customer'?<CustomerSettings/>:role==='owner'||role==='driver'?<DriverSettings/>:<AdminSettings/>;
 if(screen==='original-post-load')return role==='broker'?<BrokerPost/>:role==='customer'?<CustomerPost/>:role==='owner'?<DriverPost/>:<AdminPost/>;
 if(screen==='original-my-loads')return role==='broker'?<BrokerLoads/>:role==='customer'?<CustomerLoads/>:<AdminLoads/>;
 if(screen==='original-finance')return role==='broker'?<BrokerFinance/>:role==='customer'?<CustomerFinance/>:<AdminFinance/>;
 if(screen==='original-network')return <DriverNetwork/>;
 return <AdminInvoices/>;
}

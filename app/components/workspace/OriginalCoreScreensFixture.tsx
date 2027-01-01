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
export const originalCoreScreens=['original-settings','original-post-load','original-finance','original-network','original-invoices'] as const;
type CoreScreen=typeof originalCoreScreens[number];
type Role='carrier'|'company-admin'|'fleet'|'dispatcher'|'owner'|'driver'|'broker'|'customer';
export default function OriginalCoreScreensFixture({role,screen}:{role:Role;screen:CoreScreen}) {
 if(screen==='original-settings')return role==='broker'?<BrokerSettings/>:role==='customer'?<CustomerSettings/>:role==='owner'||role==='driver'?<DriverSettings/>:<AdminSettings/>;
 if(screen==='original-post-load')return role==='broker'?<BrokerPost/>:role==='customer'?<CustomerPost/>:role==='owner'?<DriverPost/>:<AdminPost/>;
 if(screen==='original-finance')return role==='broker'?<BrokerFinance/>:role==='customer'?<CustomerFinance/>:<AdminFinance/>;
 if(screen==='original-network')return <DriverNetwork/>;
 return <AdminInvoices/>;
}
import {notFound} from 'next/navigation';
import {headers} from 'next/headers';
import {Suspense} from 'react';
import Fixture from '../../../components/workspace/WorkspaceActionRecoveryFixture';
export default async function Page({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{screen?:string;document?:string}>}){
 if(process.env.NODE_ENV==='production'||process.env.E2E_VISUAL_FIXTURE!=='true')notFound();
 const {role}=await params;const query=await searchParams;
 if((role==='company-admin'||query.screen?.startsWith('original-driver-')||['original-job-detail','original-marketplace','original-advanced-radar','original-dashboard','original-jobs','original-diary','dialog','original-settings','original-post-load','original-finance','original-network','original-invoices','original-my-loads'].includes(query.screen??''))&&(await headers()).get('host')!=='127.0.0.1:3197')notFound();
 if(!['carrier','customer','broker','owner','driver','dispatcher','fleet','company-admin'].includes(role))notFound();
 if((role==='fleet'||role==='company-admin')&&query.screen!==undefined&&!['shell','readiness','original-dashboard','original-jobs','original-diary','original-settings','original-post-load','original-finance','original-invoices','original-my-loads'].includes(query.screen))notFound();
 if((role==='driver'||role==='owner')&&query.screen==='original-diary')notFound();
 if(query.screen==='dialog'&&role!=='carrier')notFound();
 if(['original-job-detail','original-marketplace','original-advanced-radar'].includes(query.screen??'')&&role!=='owner')notFound();
 if(query.screen?.startsWith('original-driver-')&&role!=='owner')notFound();
 if(query.screen==='original-post-load'&&!['carrier','company-admin','broker','customer','owner'].includes(role))notFound();
 if(query.screen==='original-finance'&&!['carrier','company-admin','broker','customer'].includes(role))notFound();
 if(query.screen==='original-network'&&!['owner','driver'].includes(role))notFound();
 if(query.screen==='original-my-loads'&&!['company-admin','broker','customer'].includes(role))notFound();
 if(query.screen==='original-invoices'&&!['carrier','company-admin'].includes(role))notFound();
 return <Suspense fallback={<p>Loading test fixture...</p>}><Fixture role={role as 'carrier'|'customer'|'broker'|'owner'|'driver'|'dispatcher'|'fleet'|'company-admin'} screen={query.screen??'readiness'} documentType={query.document}/></Suspense>;
}

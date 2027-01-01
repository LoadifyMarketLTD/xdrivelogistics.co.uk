import {notFound} from 'next/navigation';
import {Suspense} from 'react';
import Fixture from '../../../components/workspace/WorkspaceActionRecoveryFixture';
export default async function Page({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{screen?:string;document?:string}>}){
 if(process.env.NODE_ENV==='production'||process.env.E2E_VISUAL_FIXTURE!=='true')notFound();
 const {role}=await params;const query=await searchParams;
 if(!['carrier','customer','broker','owner','driver','dispatcher','fleet'].includes(role))notFound();
 if(role==='fleet'&&query.screen!==undefined&&!['shell','readiness','original-jobs','original-diary'].includes(query.screen))notFound();
 if((role==='driver'||role==='owner')&&query.screen==='original-diary')notFound();
 return <Suspense fallback={<p>Loading test fixture...</p>}><Fixture role={role as 'carrier'|'customer'|'broker'|'owner'|'driver'|'dispatcher'|'fleet'} screen={query.screen??'readiness'} documentType={query.document}/></Suspense>;
}

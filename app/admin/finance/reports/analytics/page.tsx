'use client';

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import ProtectedRoute from '../../../../components/ProtectedRoute';
import {useAuth} from '../../../../components/AuthContext';
import {resolveWorkspaceRole} from '../../../../../lib/workspaceRole';
import {supabase} from '../../../../../lib/supabaseClient';
import {useCompanyWorkspaceData} from '../../../../components/workspace/useCompanyWorkspaceData';
import {useAgreements} from '../../../../components/workspace/hercules/company';
import {adaptAnalytics,analyticsWindow,type AnalyticsStop} from '../../../../components/workspace/hercules/original/adapters/analytics-ops';
import OriginalAnalytics from '../../../../components/workspace/hercules/original/routes/_app/analytics';
import PageContainer from '../../../../components/workspace/hercules/original/components/page-container';
import PageHeader from '../../../../components/workspace/hercules/original/components/page-header';
import Panel from '../../../../components/workspace/hercules/original/components/panel';
import '../../../../components/workspace/hercules/original/hercules-source-scoped.css';

function AnalyticsContent(){
 const data=useCompanyWorkspaceData();
 const w=useMemo(()=>analyticsWindow(data),[data]);
 const ids=w.known?w.completed.map(j=>j.id).sort():null;
 const key=data.companyId&&ids?JSON.stringify([data.companyId,...ids]):null;
 const agreements=useAgreements(data.companyId,ids,data.jobs);
 const [result,setResult]=useState<{key:string;stops:AnalyticsStop[]|null}>();
 useEffect(()=>{
  if(!key)return;
  let cancelled=false;
  const [, ...jobIds]=JSON.parse(key) as string[];
  async function read(){
   try{const all:AnalyticsStop[]=[];
    for(let i=0;i<jobIds.length;i+=100){
     const chunk=jobIds.slice(i,i+100);
     const {data:rows,error}=await supabase.from('job_stops').select('job_id,stop_type,status,window_end,completed_at').in('job_id',chunk).limit(1001);
     if(error||!rows||rows.length>=1001||rows.some(r=>!chunk.includes(r.job_id)))throw Error('Stop evidence unavailable');
     all.push(...rows as AnalyticsStop[]);
    }
    if(!cancelled)setResult({key:key!,stops:all});
   }catch{if(!cancelled)setResult({key:key!,stops:null});}
  }
  void read();return()=>{cancelled=true;};
 },[key,data.jobs]);
 const a=adaptAnalytics(data,agreements.data,result?.key===key?result?.stops??null:null);
 return <div className="hercules-original-surface" data-hercules-analytics>
  {!a.known?<PageContainer><PageHeader eyebrow="Business intelligence" title="Performance Analytics" description="Company-scoped records from XDrive."/><Panel>{data.loading?'Loading verified company records?':'Verified activity data is unavailable or incomplete. Refresh to retry.'}</Panel></PageContainer>:<OriginalAnalytics a={a} party="Your company" reportsLink={<Link className="text-sm font-medium text-primary underline" href="/admin/finance/reports">Reports &amp; Excel exports</Link>}/>}
 </div>;
}
export default function AnalyticsPage(){const {user}=useAuth();return <ProtectedRoute allowedRoles={['owner','company_admin','company_staff']}>{user&&resolveWorkspaceRole(user)==='company_admin'?<AnalyticsContent key={user.id+':'+(user.companyId??'')}/>:<p role="alert">This analytics view is restricted to Company Admin.</p>}</ProtectedRoute>;}

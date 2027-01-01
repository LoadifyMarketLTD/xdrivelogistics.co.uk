'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';
import {useAuth} from '../../components/AuthContext';
import {resolveActiveCompanyId} from '../../../lib/activeCompany';
import {isSupabaseConfigured,supabase} from '../../../lib/supabaseClient';
import {readRouteAuthHeader} from '../../../lib/routeAuthCookie';
import {resolveWorkspaceRole} from '../../../lib/workspaceRole';
import {OwnedLoadsRegister} from '../../components/workspace/hercules/original/routes/_app/loads';
import {ref} from '../../components/workspace/hercules/my-loads-detail-adapter';
import type {WorkspaceJob,WorkspaceBid,WorkspaceDatasetState} from '../../components/workspace/useCompanyWorkspaceData';
type PostedLoad=WorkspaceJob&{created_by:string};
type State={actor:string;companyId:string|null;loading:boolean;error:string;jobs:PostedLoad[];bids:WorkspaceBid[];jobsComplete:boolean;quotesComplete:boolean};
const empty=(actor:string):State=>({actor,companyId:null,loading:true,error:'',jobs:[],bids:[],jobsComplete:false,quotesComplete:false});
function dataset<T>(data:T[],complete:boolean,loading:boolean):WorkspaceDatasetState<T>{
 return {data,availability:complete?'available':'unavailable',queryErrors:[],partialData:!complete&&!loading,limitedData:!complete&&!loading,successfulEmpty:complete&&!data.length,requested:true};
}
export default function OwnerPostedLoadsPage(){
 const params=useSearchParams();const {user}=useAuth();
 const ownerDriver=resolveWorkspaceRole(user)==='owner_driver';
 const actor=ownerDriver&&user?.id?user.id+'|'+(user.companyId??''):'';
 const [state,setState]=useState<State>(()=>empty(actor));
 const epoch=useRef(0);
 const refresh=useCallback(async()=>{
   const request=++epoch.current;const set=(value:State)=>{if(request===epoch.current)setState(value)};
   set(empty(actor));
   if(!ownerDriver||!user?.id||!isSupabaseConfigured){set({...empty(actor),loading:false,error:'Approved Owner Driver login required.'});return;}
   try{
     const companyId=await resolveActiveCompanyId({userId:user.id,fallbackCompanyId:user.companyId??null});
     if(!companyId||companyId!==user.companyId)throw Error('Your active company could not be verified.');
     const authorization=await readRouteAuthHeader();if(!authorization)throw Error('Your session has expired. Please sign in again.');
     const response=await fetch('/api/driver/posted-loads',{headers:{Authorization:authorization},cache:'no-store'});
     const result=await response.json().catch(()=>null) as {jobs?:PostedLoad[];error?:string}|null;
     if(!response.ok||!Array.isArray(result?.jobs))throw Error(result?.error??'Saved company loads are temporarily unavailable.');
     const baseJobs=result.jobs.filter(job=>job.company_id===companyId&&job.created_by===user.id);
     // Existing owner endpoint defines the authorized exact row set; supplementary fields remain RLS-scoped.
     const ids=baseJobs.map(j=>j.id);
     let jobs=baseJobs;let fieldsComplete=ids.length===0;
     if(ids.length){
       const detail=await supabase.from('jobs').select('id,company_id,created_by,status,current_status,pickup_location,pickup_postcode,delivery_location,delivery_postcode,pickup_datetime,delivery_datetime,created_at,updated_at,vehicle_type,cargo_type,customer_reference,client_name,load_reference,load_ref,booking_reference,exchange_visibility,direct_invite_company_id,visibility_group_id,budget_amount,assigned_driver_id,assigned_company_id,awarded_carrier_company_id,requested_vehicle_label,pallets,payment_terms').eq('company_id',companyId).eq('created_by',user.id).in('id',ids);
       if(!detail.error){const exact=((detail.data??[]) as unknown as PostedLoad[]).filter(j=>j.company_id===companyId&&j.created_by===user.id&&ids.includes(j.id));const byId=new Map(exact.map(j=>[j.id,j]));jobs=baseJobs.map(j=>({...j,...byId.get(j.id)}));fieldsComplete=byId.size===ids.length;}
     }
     const jobsComplete=baseJobs.length===result.jobs.length&&baseJobs.length<200&&fieldsComplete;
     let bids:WorkspaceBid[]=[];let quotesComplete=false;
     if(['owner','admin','dispatcher'].includes(String(user.membershipRole??'').toLowerCase())){
       const ids=jobs.map(j=>j.id);
       if(!ids.length)quotesComplete=jobsComplete;
       else{
         const res=await supabase.from('job_bids').select('id,job_id,company_id,bidder_user_id,bid_price_gbp,amount,currency,message,status,viewed_at,shortlisted_at,poster_archived_at,bidder_archived_at,created_at,companies:companies!job_bids_company_id_fkey(name)',{count:'exact'}).in('job_id',ids).neq('bidder_user_id',user.id).order('created_at',{ascending:false}).limit(500);
         if(!res.error){bids=((res.data??[]) as unknown as WorkspaceBid[]).filter(b=>ids.includes(b.job_id)&&b.bidder_user_id!==user.id);quotesComplete=typeof res.count==='number'&&res.count===bids.length;}
       }
     }
     set({actor,companyId,loading:false,error:'',jobs,bids,jobsComplete,quotesComplete});
   }catch(reason){set({...empty(actor),loading:false,error:reason instanceof Error?reason.message:'Could not load your saved work.'});}
 },[actor,ownerDriver,user?.id,user?.companyId,user?.membershipRole]);
 useEffect(()=>{void refresh();return()=>{epoch.current++;};},[refresh]);
 const scoped=state.actor===actor?state:empty(actor);
 const data=useMemo(()=>({...scoped,datasets:{jobs:dataset(scoped.jobs,scoped.jobsComplete,scoped.loading),bids:dataset(scoped.bids,scoped.quotesComplete,scoped.loading)},refresh}),[scoped,refresh]);
 const newJobId=params.get('created');const newlySaved=newJobId&&scoped.jobs.find(job=>job.id===newJobId);
 const notice=newJobId?<p role="status" className="rounded-lg border bg-muted p-3 text-sm">{scoped.loading?'Checking your newly saved load...':newlySaved?(newlySaved.status==='draft'?'Private draft saved: ':'Load saved: ')+ref(newlySaved):scoped.error?'Could not verify the saved load.':'Saved load not found in your company view. Refresh to check again.'}</p>:null;
 return <ProtectedRoute allowedRoles={['driver']}><OwnedLoadsRegister role="driver" data={data} ownerNotice={<>{notice}{!scoped.loading&&scoped.jobs.length>=200&&<p role="status" className="text-sm text-muted-foreground">Showing the latest 200 records only.</p>}</>}/></ProtectedRoute>;
}

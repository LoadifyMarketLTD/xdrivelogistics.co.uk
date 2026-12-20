'use client';
import Link from 'next/link';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {resolveActiveCompanyId} from '../../../lib/activeCompany';
import {isSupabaseConfigured,supabase} from '../../../lib/supabaseClient';
import {useAuth} from '../AuthContext';
import {scopedDocuments,type CompanyComplianceRecord} from './hercules/compliance-register-model';
import OriginalCompliance from './hercules/original/routes/_app/compliance';
import {Button,buttonVariants} from './hercules/original/components/ui/button';
import './hercules/original/hercules-source-scoped.css';
const labels:Record<string,string>={operator_licence:'Operator Licence',public_liability:'Public Liability',goods_in_transit:'Goods in Transit',vehicle_insurance:'Vehicle Insurance',employers_liability:'Employers Liability',motor_fleet_insurance:'Motor Fleet Insurance',vat_registration:'VAT Registration',company_registration:'Company Registration'};
const label=(value:string)=>labels[value]??value.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export default function CompanyDocumentsPage(){
 const {user}=useAuth();
 const [companyId,setCompanyId]=useState<string|null>(null),[resolvedUser,setResolvedUser]=useState<string|null>(null),[resolvedContext,setResolvedContext]=useState<string|null>(null);
 const [documents,setDocuments]=useState<CompanyComplianceRecord[]>([]),[loadedCompany,setLoadedCompany]=useState<string|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[openingId,setOpeningId]=useState<string|null>(null);
 useEffect(()=>{
  let cancelled=false;setCompanyId(null);setResolvedUser(null);setResolvedContext(null);setLoadedCompany(null);setDocuments([]);setLoading(true);
  const resolve=async()=>{try{if(!user?.id){if(!cancelled){setError('Company context is unavailable.');setLoading(false)}return}
   const resolved=await resolveActiveCompanyId({userId:user.id,fallbackCompanyId:user.companyId??null});
   if(!cancelled){setResolvedUser(user.id);setResolvedContext(user.companyId??null);setCompanyId(resolved??null);if(!resolved){setError('Company context is unavailable, so company documents cannot be shown safely.');setLoading(false)}}
  }catch{if(!cancelled){setError('Company context could not be verified.');setLoading(false)}}};
  void resolve();return()=>{cancelled=true};
 },[user?.id,user?.companyId]);
 useEffect(()=>{
  if(!companyId||resolvedUser!==user?.id)return;
  const controller=new AbortController();setLoading(true);setError('');setDocuments([]);setLoadedCompany(null);
  const load=async()=>{try{
   if(!isSupabaseConfigured)throw new Error('Supabase is not configured for this workspace.');
   const {data:sessionData}=await supabase.auth.getSession(),token=sessionData.session?.access_token;
   if(!token)throw new Error('Your session has expired. Please sign in again.');
   const response=await fetch('/api/company/documents?companyId='+encodeURIComponent(companyId),{headers:{Authorization:'Bearer '+token},signal:controller.signal});
   const payload=await response.json().catch(()=>({})) as {documents?:CompanyComplianceRecord[];error?:string};
   if(!response.ok)throw new Error(payload.error??'Company documents could not be loaded.');
   if(!Array.isArray(payload.documents))throw new Error('Company document register was not supplied.');
   if(!controller.signal.aborted){setDocuments(scopedDocuments(payload.documents,companyId));setLoadedCompany(companyId)}
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Company documents could not be loaded.')}finally{if(!controller.signal.aborted)setLoading(false)}};
  void load();return()=>controller.abort();
 },[companyId,resolvedUser,user?.id]);
 const available=!!companyId&&resolvedUser===user?.id&&resolvedContext===(user?.companyId??null)&&loadedCompany===companyId&&!loading;
 const scoped=useMemo(()=>available?scopedDocuments(documents,companyId):[],[available,documents,companyId]);
 const openDocument=useCallback(async(documentId:string)=>{
  if(!available||!scoped.some(d=>d.id===documentId&&d.file_path))return;
  setOpeningId(documentId);setError('');
  try{const {data:sessionData}=await supabase.auth.getSession(),token=sessionData.session?.access_token;
   if(!token)throw new Error('Your session has expired. Please sign in again.');
   const response=await fetch('/api/company/documents/signed-url?id='+encodeURIComponent(documentId),{headers:{Authorization:'Bearer '+token}});
   const payload=await response.json().catch(()=>({})) as {signedUrl?:string;error?:string};
   if(!response.ok||!payload.signedUrl)throw new Error(payload.error??'Unable to open the company document.');
   window.open(payload.signedUrl,'_blank','noopener,noreferrer');
  }catch(e){setError(e instanceof Error?e.message:'Unable to open the company document.')}finally{setOpeningId(null)}
 },[available,scoped]);
 return <div className="hercules-original-surface"><OriginalCompliance documents={scoped.map(d=>({id:d.id,entity:'company',entityName:'Your company',type:label(d.doc_type),uploadedAt:d.created_at,expiresAt:d.expiry_date,rawStatus:d.status,rejectionReason:d.review_notes,action:d.file_path?<Button variant="secondary" size="sm" disabled={openingId===d.id} onClick={()=>void openDocument(d.id)}>{openingId===d.id?'Opening...':'Open'}</Button>:<span>No file recorded</span>}))} available={available} loading={loading} error={error} entities={['company']} actions={<Link href="/onboarding/documents" className={buttonVariants({variant:'secondary'})}>View or replace my onboarding documents</Link>}/></div>;
}
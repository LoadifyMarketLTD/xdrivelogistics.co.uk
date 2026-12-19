'use client';
import Link from 'next/link';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Building2,FileCheck2,FileWarning,IdCard} from 'lucide-react';
import {resolveActiveCompanyId} from '../../../lib/activeCompany';
import {isSupabaseConfigured,supabase} from '../../../lib/supabaseClient';
import {useAuth} from '../AuthContext';
import {ActionButton,AlertBanner,StatusBadge} from './WorkspaceUI';
import PageContainer from './hercules/page-container';
import PageHeader from './hercules/page-header';
import KpiCard from './hercules/kpi-card';
import Panel from './hercules/panel';
import {daysToExpiry,documentMetrics,documentState,filterDocuments,scopedDocuments,type CompanyComplianceRecord,type DocumentFilter} from './hercules/compliance-register-model';
import './hercules/role-dashboards.css';
import './hercules/compliance-register.css';

const labels:Record<string,string>={operator_licence:'Operator Licence',public_liability:'Public Liability',goods_in_transit:'Goods in Transit',vehicle_insurance:'Vehicle Insurance',employers_liability:'Employers Liability',motor_fleet_insurance:'Motor Fleet Insurance',vat_registration:'VAT Registration',company_registration:'Company Registration'};
const label=(value:string)=>labels[value]??value.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const date=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'Not set';
const filters:{id:DocumentFilter;label:string}[]=[{id:'all',label:'All'},{id:'approved',label:'Approved'},{id:'expiring',label:'Expiring'},{id:'needs_attention',label:'Expired / rejected'},{id:'review',label:'In review'},{id:'other',label:'Other'}];

export default function CompanyDocumentsPage(){
 const {user}=useAuth();
 const [companyId,setCompanyId]=useState<string|null>(null),[resolvedUser,setResolvedUser]=useState<string|null>(null),[resolvedContext,setResolvedContext]=useState<string|null>(null);
 const [documents,setDocuments]=useState<CompanyComplianceRecord[]>([]),[loadedCompany,setLoadedCompany]=useState<string|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[openingId,setOpeningId]=useState<string|null>(null);
 const [filter,setFilter]=useState<DocumentFilter>('all'),[search,setSearch]=useState(''),[page,setPage]=useState(1);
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
 const now=new Date();
 const scoped=useMemo(()=>available?scopedDocuments(documents,companyId):[],[available,documents,companyId]);
 const metrics=documentMetrics(scoped,available,now),rows=filterDocuments(scoped,filter,search,now);
 const pages=Math.max(1,Math.ceil(rows.length/20)),current=Math.min(page,pages);
 const select=(next:DocumentFilter)=>{setFilter(next);setPage(1)};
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
 return <PageContainer className="hercules-compliance-register">
  <PageHeader eyebrow="Business" title="Compliance and Documents" description="Company-level compliance evidence and recorded review state. Documents are reviewed by XDrive compliance; this workspace cannot self-approve evidence." actions={<Link href="/onboarding/documents" className="hercules-compliance-link">View or replace my onboarding documents</Link>}/>
  {error&&<AlertBanner tone="danger">{error}</AlertBanner>}
  <div className="hercules-role-kpis hercules-compliance-kpis">
   <KpiCard label="Recorded approval rate" value={metrics.approval===null?null:metrics.approval+'%'} icon={<FileCheck2 size={16}/>} tone="success" hint="Not an eligibility assessment"/>
   <KpiCard label="Expiring in 30 days" value={metrics.expiring} icon={<FileWarning size={16}/>} tone="warning" onSelect={()=>select('expiring')}/>
   <KpiCard label="Expired or rejected" value={metrics.attention} icon={<FileWarning size={16}/>} tone="danger" hint="Recorded evidence only" onSelect={()=>select('needs_attention')}/>
   <KpiCard label="Awaiting review" value={metrics.review} icon={<IdCard size={16}/>} tone="info" onSelect={()=>select('review')}/>
  </div>
  <Panel title="Company compliance register" description="Company documents, recorded statuses and review notes. Private files open only through the existing company-scoped signed link.">
   <div className="hercules-compliance-toolbar"><div>{filters.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>select(f.id)}>{f.label}{f.id==='all'&&available?' '+scoped.length:''}</button>)}</div><input type="search" aria-label="Search company documents" placeholder="Search document or review note" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>
   <div className="hercules-compliance-table"><table><thead><tr>{['Holder','Document','Uploaded','Expires','Status','Review note','Action'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
    {rows.slice((current-1)*20,current*20).map(d=>{const state=documentState(d,now),days=daysToExpiry(d.expiry_date,now);return <tr key={d.id}>
     <td><div className="hercules-compliance-holder"><Building2 size={16}/><div><strong>{'Your company'}</strong><small>Company</small></div></div></td>
     <td><strong>{label(d.doc_type)}</strong></td><td>{date(d.created_at)}</td><td>{date(d.expiry_date)}{days!==null&&<small>{days<0?Math.abs(days)+' days ago':days+' days remaining'}</small>}</td>
     <td><StatusBadge value={state==='review'?d.status:state==='other'?d.status:state} tone={state==='approved'?'green':state==='expired'||state==='rejected'?'red':'orange'}/></td>
     <td>{d.review_notes?.trim()||'Not supplied'}</td><td>{d.file_path?<ActionButton tone="secondary" disabled={openingId===d.id} onClick={()=>void openDocument(d.id)}>{openingId===d.id?'Opening...':'Open'}</ActionButton>:'No file recorded'}</td>
    </tr>})}
    {!rows.length&&<tr><td colSpan={7} role="status">{loading?'Loading company documents...':!available?'Company document register unavailable.':scoped.length?'No documents match the filters.':'No company documents recorded.'}</td></tr>}
   </tbody></table></div>
   {available&&<div className="hercules-compliance-pagination"><span>{rows.length} records</span><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current} of {pages}</span><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>Next</button></div>}
  </Panel>
  <Panel title="Document rules" description="Recorded review state is not a new commercial eligibility rule."><div className="hercules-compliance-rules"><div className="hercules-compliance-table"><table><thead><tr><th scope="col">Document</th><th scope="col">Applies to</th><th scope="col">Basis</th><th scope="col">Effect if missing</th></tr></thead><tbody>{["Goods in Transit","Vehicle Insurance"].map(name=><tr key={name}><td><strong>{name}</strong></td><td>Where applicable</td><td>Existing commercial insurance rule</td><td>Existing XDrive eligibility rules; no new restriction</td></tr>)}</tbody></table></div><p>Other uploaded records remain visible without creating new mandatory commercial requirements. Only documents belonging to your own application can be replaced; no self-approval or new review permission is introduced.</p></div></Panel>
 </PageContainer>
}

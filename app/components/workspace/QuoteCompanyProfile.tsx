'use client';
import {useEffect,useState} from 'react';
import {supabase} from '../../../lib/supabaseClient';
import {Button} from './hercules/original/components/ui/button';
import {Tabs,TabsContent,TabsList,TabsTrigger} from './hercules/original/components/ui/tabs';

/** Posting member profile on the original Hercules line tabs and info tiles. */
type Section={state:string;message:string;items?:string[]};
type Profile={member:Record<string,unknown>;sections:Record<string,Section>};
const tabs=[['details','Member Details'],['feedback','Feedback'],['users','Team / Users'],['specialistServices','Specialist Services'],['charges','Charges'],['bookingFooter','Booking Conditions'],['businessDocuments','Business Documents']];
const val=(v:unknown)=>typeof v==='string'&&v.trim()?v:typeof v==='number'?String(v):'Not supplied';
function Fields({title,rows,note}:{title:string;rows:[string,unknown][];note?:string}){
 return <section className="space-y-2">
  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
  <dl className="grid grid-cols-2 gap-2 text-sm">{rows.map(([label,value])=><div key={label} className="min-w-0 rounded-lg border p-2.5"><dt className="text-muted-foreground">{label}</dt><dd className="break-words pt-0.5 font-medium">{val(value)}</dd></div>)}</dl>
  {note&&<p className="text-sm text-muted-foreground">{note}</p>}
 </section>;
}
export default function QuoteCompanyProfile({companyId,jobTerms}:{companyId?:string|null;jobTerms?:string|null}){
 const [profile,setProfile]=useState<Profile|null>(null),[error,setError]=useState(''),[tab,setTab]=useState('details'),[retry,setRetry]=useState(0);
 useEffect(()=>{const c=new AbortController();setProfile(null);setError('');if(!companyId){setError('Company identity unavailable.');return}void(async()=>{try{const {data}=await supabase.auth.getSession();const token=data.session?.access_token;if(!token)throw Error('Sign in again to view this member.');const r=await fetch('/api/member-profile/'+encodeURIComponent(companyId),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:c.signal});const p=await r.json();if(!r.ok||!p.member)throw Error(p.error||'Profile unavailable');if(!c.signal.aborted)setProfile(p)}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Profile unavailable')}})();return()=>c.abort()},[companyId,retry]);
 if(error)return <div role="alert">{error} <Button size="sm" variant="secondary" onClick={()=>setRetry(n=>n+1)}>Retry</Button></div>;
 if(!profile)return <p role="status">Loading company profile...</p>;
 const m=profile.member,f=m.feedbackLast90Days as Record<string,unknown>|undefined;
 return <div className="space-y-4">
  <div><h2 className="text-lg font-semibold">{val(m.name)}</h2><p className="text-sm text-muted-foreground">{val(m.memberId)} · {val(m.memberType)} · Member since {typeof m.memberSince==='string'?new Date(m.memberSince).toLocaleDateString('en-GB'):'Not supplied'}</p></div>
  <Tabs value={tab} onValueChange={setTab}>
   <div className="overflow-x-auto"><TabsList variant="line" aria-label="Company profile">{tabs.map(([id,label])=><TabsTrigger key={id} value={id} className="cursor-pointer">{label}</TabsTrigger>)}</TabsList></div>
   <TabsContent value="details" className="space-y-4 pt-2">
    <Fields title="Company & Membership" rows={[['Company',m.name],['Member ID',m.memberId],['Company registration number',m.companyNumber],['VAT number',m.vatNumber],['Member type',m.memberType],['Account status',m.status],['Operator licence',m.operatorLicence],['Fleet',m.fleet]]}/>
    <Fields title="Business Contact" rows={[['Main contact',m.contactName],['Business phone',m.businessPhone],['Secondary phone',m.phone2],['Business email',m.email],['Website',m.website]]}/>
    <Fields title="Commercial Terms" rows={[['Job payment terms',jobTerms],['Company default terms',m.paymentTerms],['Finance email',m.email2]]}/>
    <Fields title="Business Location" rows={[['Town',(m.billingAddress as Record<string,unknown>|undefined)?.town],['Postcode area',typeof m.postcode==='string'?m.postcode.trim().split(/\s+/)[0]:null]]} note="Full billing details are not displayed in this pre-award view."/>
   </TabsContent>
   {tabs.slice(1).map(([id,label])=>{const s=profile.sections[id];return <TabsContent key={id} value={id} className="space-y-3 pt-2">
    {id==='feedback'&&f&&<Fields title={label} rows={[['Reviews (90 days)',f.count],['Average rating / 5',f.averageRating],['Would use again (%)',f.wouldUseAgainPercent],['Prompt delivery (%)',f.deliveredPromptlyPercent],['Courteous (%)',f.courteousPercent]]}/>}
    <p className="text-sm text-muted-foreground">{s?.message??'Information unavailable'}</p>
    {s?.state==='available'&&s.items?.length?<ul className="divide-y rounded-lg border">{s.items.map((item,i)=><li key={i} className="p-3 text-sm">{item}</li>)}</ul>:null}
   </TabsContent>;})}
  </Tabs>
 </div>;
}

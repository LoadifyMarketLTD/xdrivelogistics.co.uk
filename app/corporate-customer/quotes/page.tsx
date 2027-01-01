import { redirect } from 'next/navigation';
import CorporateShell from '../_components/CorporateShell';
import Panel from '../../components/workspace/hercules/original/components/panel';
import { Button } from '../../components/workspace/hercules/original/components/ui/button';
import { corporateSession } from '../_components/session';
export const dynamic='force-dynamic';
const path='/corporate-customer/quotes';
async function accept(form:FormData){
 'use server';
 const {scoped}=await corporateSession(path);
 const id=String(form.get('quotation_id')??'');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect(path+'?error=invalid');
 const {error}=await scoped.rpc('corporate_accept_quote',{p_quote_id:id});
 if(error) redirect(path+'?error=unavailable');
 redirect('/corporate-customer/bookings');
}
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){
 const {scoped,tenant,email}=await corporateSession(path);
 const query=await searchParams;
 const {data,error}=await scoped.from('corporate_quotations').select('id,request_id,amount_minor,currency,valid_until,corporate_transport_requests!inner(status,collection_address,delivery_address)').eq('tenant_id',tenant).order('created_at',{ascending:false}).limit(100);
 if(error) throw new Error('Quotations unavailable');
 const rows=(data??[]) as unknown as {id:string;request_id:string;amount_minor:number;currency:string;valid_until:string;corporate_transport_requests:{status:string;collection_address:string;delivery_address:string}}[];
 return <CorporateShell account={email}><Panel title="My quotes" description="Review transport quotations and confirm your booking.">
 {query.error&&<p role="alert" className="p-4 text-red-700">This quotation could not be accepted. Please review its current status.</p>}
 {!rows.length?<p className="p-6">No quotations yet.</p>:<div className="divide-y">{rows.map(q=>{const r=q.corporate_transport_requests;const available=r.status==='quoted'&&Date.parse(q.valid_until)>Date.now();return <article key={q.id} className="flex flex-wrap items-center justify-between gap-4 p-5"><div><h3 className="font-semibold">{r.collection_address} to {r.delivery_address}</h3><p className="text-sm">{new Intl.NumberFormat('en-GB',{style:'currency',currency:q.currency}).format(q.amount_minor/100)} · Valid until {new Date(q.valid_until).toLocaleDateString('en-GB')}</p><p className="text-sm">{r.status}</p></div>{available&&<form action={accept}><input type="hidden" name="quotation_id" value={q.id}/><Button variant="commercial" type="submit">Accept quote</Button></form>}</article>})}</div>}
 </Panel></CorporateShell>;
}
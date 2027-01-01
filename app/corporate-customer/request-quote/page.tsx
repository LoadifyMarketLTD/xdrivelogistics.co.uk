import { redirect } from 'next/navigation';
import { corporateSession } from '../_components/session';
import CorporateShell from '../_components/CorporateShell';
import QuoteRequestForm from '../_components/QuoteRequestForm';
export const dynamic='force-dynamic';
const path='/corporate-customer/request-quote';
async function submit(form:FormData){
 'use server';
 const {tenant,userId,scoped}=await corporateSession(path);
 const read=(key:string)=>String(form.get(key)??'').trim();
 const origin=read('collection_address'),destination=read('delivery_address'),cargo=read('cargo_description'),collection=read('collection_date'),delivery=read('delivery_date'),weight=Number(read('weight_kg')),vehicle=read('vehicle_type'),notes=read('special_instructions');
 if(origin.length<5||origin.length>500||destination.length<5||destination.length>500||!cargo||cargo.length>2000||!Number.isFinite(weight)||weight<=0||!/^\d{4}-\d{2}-\d{2}$/.test(collection)||!/^\d{4}-\d{2}-\d{2}$/.test(delivery)||delivery<collection||!['Any','Small van','Large van','Luton','HGV'].includes(vehicle)||notes.length>2000) redirect(path+'?error=invalid');
 const {error}=await scoped.from('corporate_transport_requests').insert({tenant_id:tenant,created_by:userId,collection_address:origin,delivery_address:destination,cargo_description:cargo,collection_date:collection,delivery_date:delivery,weight_kg:weight,vehicle_type:vehicle,special_instructions:notes,status:'requested'});
 if(error) throw new Error('Unable to save transport request');
 redirect(path+'?submitted=1');
}
export default async function Page({searchParams}:{searchParams:Promise<{submitted?:string;error?:string}>}){
 const {email}=await corporateSession(path);
 const query=await searchParams;
 return <CorporateShell account={email}><QuoteRequestForm action={submit} query={query}/></CorporateShell>;
}

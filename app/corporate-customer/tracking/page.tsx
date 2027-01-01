import { corporateSession } from '../_components/session';
import CorporateShell from '../_components/CorporateShell';
import TrackingView from '../_components/TrackingView';
export const dynamic='force-dynamic';
export default async function Page(){
 const {tenant,scoped,email}=await corporateSession('/corporate-customer/tracking');
 const {data,error}=await scoped.from('corporate_shipments').select('id,status,booking_id').eq('tenant_id',tenant);
 if(error) throw new Error('Unable to retrieve consignments');
 const {data:bookings,error:be}=await scoped.from('corporate_bookings').select('id,request_id').eq('tenant_id',tenant);
 const {data:requests,error:re}=await scoped.from('corporate_transport_requests').select('id,collection_address,delivery_address').eq('tenant_id',tenant);
 if(be||re) throw new Error('Unable to retrieve consignment details');
 const jobs=(data??[]).map(s=>{const b=bookings?.find(b=>b.id===s.booking_id);const r=requests?.find(r=>r.id===b?.request_id);return {id:s.id,reference:s.id,status:s.status,customer:'Corporate Customer',origin:{city:r?.collection_address??'Unavailable'},destination:{city:r?.delivery_address??'Unavailable'}}});
 return <CorporateShell account={email}><TrackingView jobs={jobs}/></CorporateShell>;
}
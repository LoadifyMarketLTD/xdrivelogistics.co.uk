import CommercialRegister from '../_components/CommercialRegister';
export const dynamic='force-dynamic';
export default function Page(){return <CommercialRegister route='bookings' title='Bookings' table='corporate_bookings' fields='id,request_id,quotation_id,created_at' columns={['id','request_id','created_at']}/>;}

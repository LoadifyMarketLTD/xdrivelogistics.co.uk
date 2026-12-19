import CommercialRegister from '../_components/CommercialRegister';
export const dynamic='force-dynamic';
export default function Page(){return <CommercialRegister route='shipments' title='Shipments' table='corporate_shipments' fields='id,booking_id,status' columns={['id','booking_id','status']}/>;}

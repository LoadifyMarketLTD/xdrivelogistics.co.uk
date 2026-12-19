import CommercialRegister from '../_components/CommercialRegister';
export const dynamic='force-dynamic';
export default function Page(){return <CommercialRegister route='invoices' title='Invoices' table='corporate_invoices' fields='id,booking_id,amount_minor,currency,created_at' columns={['id','amount_minor','created_at']}/>;}

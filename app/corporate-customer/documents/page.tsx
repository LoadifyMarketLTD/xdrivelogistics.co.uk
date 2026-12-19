import CommercialRegister from '../_components/CommercialRegister';
export const dynamic='force-dynamic';
export default function Page(){return <CommercialRegister route='documents' title='Documents & POD' table='corporate_pod_documents' fields='id,shipment_id,verified_at' columns={['id','shipment_id','verified_at']}/>;}

import { corporateSession } from '../_components/session';
import CorporateShell from '../_components/CorporateShell';
import MessengerView from '../_components/MessengerView';
export const dynamic='force-dynamic';
export default async function Page(){
 const {email}=await corporateSession('/corporate-customer/messages');
 return <CorporateShell account={email}><MessengerView/></CorporateShell>;
}
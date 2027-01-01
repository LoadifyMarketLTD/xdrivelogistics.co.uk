import { corporateSession } from '../_components/session';
import CorporateShell from '../_components/CorporateShell';
import SettingsView from '../_components/SettingsView';
export const dynamic='force-dynamic';
export default async function Page(){
 const {tenant,email}=await corporateSession('/corporate-customer/settings');
 return <CorporateShell account={email}><SettingsView tenant={tenant} email={email}/></CorporateShell>;
}
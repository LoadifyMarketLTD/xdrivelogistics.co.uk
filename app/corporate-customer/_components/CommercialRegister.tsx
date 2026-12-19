import RegisterView from './RegisterView';
import CorporateShell from './CorporateShell';
import Panel from './panel';
import { corporateSession } from './session';
export default async function CommercialRegister({route,title,table,fields,columns}:{route:string;title:string;table:string;fields:string;columns:string[]}) {
 const {scoped,tenant}=await corporateSession('/corporate-customer/'+route);
 const {data,error}=await scoped.from(table).select(fields).eq('tenant_id',tenant).order('id',{ascending:true}).limit(100);
 if(error) throw new Error('Commercial records unavailable');
 const rows=(data ?? []) as unknown as Record<string,unknown>[];
 return <CorporateShell><RegisterView title={title} rows={rows} columns={columns}/></CorporateShell>;
}

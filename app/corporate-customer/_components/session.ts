import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { notFound, redirect } from 'next/navigation';
import { supabaseValidator } from '../../api/_lib/supabaseAdmin';
import { ROUTE_AUTH_COOKIE_NAME } from '../../../lib/routeAuthCookie';
import { corporateTenant } from './access';
export async function corporateSession(path: string) {
 const token = (await cookies()).get(ROUTE_AUTH_COOKIE_NAME)?.value;
 if (!token) redirect('/login?next='+encodeURIComponent(path));
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if (!supabaseValidator || !url || !key) notFound();
 const {data,error}=await supabaseValidator.auth.getUser(token);
 const tenant=corporateTenant(data.user?.app_metadata);
 if(error || !data.user || !tenant) notFound();
 const scoped=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const membership=await scoped.from('corporate_customer_memberships').select('tenant_id').eq('user_id',data.user.id).eq('active',true).maybeSingle();
 if(membership.error || membership.data?.tenant_id!==tenant) notFound();
 return {tenant,userId:data.user.id,email:data.user.email,scoped};
}
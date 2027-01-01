import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { notFound, redirect } from 'next/navigation';
import { supabaseValidator } from '../api/_lib/supabaseAdmin';
import { ROUTE_AUTH_COOKIE_NAME } from '../../lib/routeAuthCookie';
import { corporateTenant } from './_components/access';
import CorporateShell from './_components/CorporateShell';
import CorporateDashboard from './_components/CorporateDashboard';
export const dynamic = 'force-dynamic';
export default async function CorporateCustomerPage() {
  const token = (await cookies()).get(ROUTE_AUTH_COOKIE_NAME)?.value;
  if (!token) redirect('/login?next=%2Fcorporate-customer');
  if (!supabaseValidator) notFound();
  const {data, error} = await supabaseValidator.auth.getUser(token);
  if (error || !data.user || !corporateTenant(data.user.app_metadata)) notFound();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) notFound();
  const scoped = createClient(url, key, { global: { headers: { Authorization: 'Bearer ' + token } }, auth: { persistSession: false, autoRefreshToken: false } });
  const {data: membership, error: membershipError} = await scoped.from('corporate_customer_memberships').select('tenant_id').eq('user_id', data.user.id).eq('active', true).maybeSingle();
  if (membershipError || !membership || membership.tenant_id !== corporateTenant(data.user.app_metadata)) notFound();
  const {data: requests, error: requestsError} = await scoped.from('corporate_transport_requests').select('id,collection_address,delivery_address,status,created_at').eq('tenant_id', membership.tenant_id).order('created_at', {ascending:false}).limit(100);
  if (requestsError) throw new Error('Corporate transport data unavailable');
  const [quotes, shipments, pods] = await Promise.all([
    scoped.from('corporate_quotations').select('id,corporate_transport_requests!inner(status)',{count:'exact',head:true}).eq('tenant_id',membership.tenant_id).eq('corporate_transport_requests.status','quoted').gt('valid_until',new Date().toISOString()),
    scoped.from('corporate_shipments').select('id',{count:'exact',head:true}).eq('tenant_id',membership.tenant_id).in('status',['allocated','in_transit']),
    scoped.from('corporate_pod_documents').select('id',{count:'exact',head:true}).eq('tenant_id',membership.tenant_id).not('verified_at','is',null)
  ]);
  if(quotes.error || shipments.error || pods.error) throw new Error('Corporate commercial metrics unavailable');
  return <CorporateShell account={data.user.email}><CorporateDashboard requests={requests ?? []} commercial={{quotes:quotes.count??0,shipments:shipments.count??0,pods:pods.count??0}}/></CorporateShell>;
}

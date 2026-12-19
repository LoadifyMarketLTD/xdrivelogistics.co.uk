import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { supabaseAdmin } from '../../_lib/supabaseAdmin';
import { requireCompanyCapability, isCompanyCapabilityContext } from '../_lib/requireCompanyCapability';
const json=(status:number,body:unknown)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const schema=z.object({companyId:z.string().uuid(),requestId:z.string().uuid(),amountMinor:z.number().int().positive().max(100000000),validUntil:z.string().datetime()});
export async function GET(request:NextRequest){
 const companyId=new URL(request.url).searchParams.get('companyId')??'';
 const admin=await requireCompanyCapability(request,companyId,'quotes.submit');
 if(!isCompanyCapabilityContext(admin)) return admin;
 if(!supabaseAdmin) return json(503,{error:'Service unavailable'});
 const {data:links,error}=await supabaseAdmin.from('corporate_commercial_company_links').select('tenant_id').eq('company_id',admin.companyId).eq('active',true);
 if(error) return json(503,{error:'Corporate requests unavailable'});
 const tenants=(links??[]).map(l=>l.tenant_id);
 if(!tenants.length) return json(200,{requests:[]});
 const result=await supabaseAdmin.from('corporate_transport_requests').select('id,collection_address,delivery_address,cargo_description,collection_date,delivery_date,weight_kg,vehicle_type,status,created_at').in('tenant_id',tenants).in('status',['requested','quoted']).order('created_at',{ascending:false}).limit(100);
 return result.error?json(503,{error:'Corporate requests unavailable'}):json(200,{requests:result.data??[]});
}
export async function POST(request:NextRequest){
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success) return json(400,{error:'Invalid quotation'});
 const p=parsed.data;
 const admin=await requireCompanyCapability(request,p.companyId,'quotes.submit');
 if(!isCompanyCapabilityContext(admin)) return admin;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key) return json(503,{error:'Service unavailable'});
 const scoped=createClient(url,key,{global:{headers:{Authorization:'Bearer '+admin.token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await scoped.rpc('corporate_submit_quote',{p_company_id:admin.companyId,p_request_id:p.requestId,p_amount_minor:p.amountMinor,p_valid_until:p.validUntil});
 return error?json(error.code==='42501'?403:409,{error:'Quotation could not be submitted'}):json(201,{quotationId:data});
}
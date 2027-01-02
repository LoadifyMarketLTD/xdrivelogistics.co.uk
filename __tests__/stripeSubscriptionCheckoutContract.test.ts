import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const source = readFileSync(
  join(process.cwd(), 'app/api/billing/subscription/checkout/route.ts'),
  'utf8',
);

describe('Stripe subscription Checkout contract', () => {
  it('saves the billing address collected by Checkout for automatic tax', () => {
    expect(source).toContain("'automatic_tax[enabled]': true");
    expect(source).toContain("'customer_update[address]': 'auto'");
  });
});

const fixture = vi.hoisted(()=>({profile:'customer',companyType:'customer',vehicleCount:0,existing:null as Record<string,unknown>|null,writes:[] as Record<string,unknown>[],stripe:[] as Array<{path:string;params:Record<string,unknown>}>}));
vi.mock('../app/api/_lib/supabaseAdmin',()=>({
  isSupabaseAdminConfigured:true,getBearerToken:()=> 'fixture-token',
  supabaseValidator:{auth:{getUser:async()=>({data:{user:{id:'11111111-1111-4111-8111-111111111111',email:'fixture@example.invalid'}},error:null})}},
  supabaseAdmin:{from(table:string){
    const result=()=>table==='profiles'?{data:{role:fixture.profile,status:'active',is_driver:fixture.profile==='driver'},error:null}:table==='companies'?{data:{company_type:fixture.companyType},error:null}:table==='company_memberships'?{data:{company_id:'22222222-2222-4222-8222-222222222222',role_in_company:'owner',status:'active'},error:null}:table==='vehicles'?{count:fixture.vehicleCount,error:null}:{data:fixture.existing,error:null};
    const chain={select:()=>chain,eq:()=>chain,is:()=>chain,limit:async()=>({data:[],error:null}),maybeSingle:async()=>result(),then:(resolve:(v:unknown)=>void)=>resolve(result()),update:(value:Record<string,unknown>)=>{fixture.writes.push(value);return chain;},insert:async(value:Record<string,unknown>)=>{fixture.writes.push(value);return {error:null};}};
    return chain;
  }}
}));
vi.mock('../app/api/_lib/stripeServer',()=>({isStripeServerConfigured:true,stripeRequest:async(path:string,opts:{params:Record<string,unknown>})=>{fixture.stripe.push({path,params:opts.params});return path==='/customers'?{id:'cus_fixture'}:{id:'cs_fixture',url:'https://checkout.stripe.com/fixture'};}}));
vi.mock('../lib/siteUrl',()=>({getCanonicalSiteOrigin:()=> 'https://fixture.invalid'}));
import {POST as checkout} from '../app/api/billing/subscription/checkout/route';
const cutoff=1806534000,companyId='22222222-2222-4222-8222-222222222222';
const request=(planId:string,company=true)=>new NextRequest('https://fixture.invalid/api/billing/subscription/checkout',{method:'POST',body:JSON.stringify({planId,companyId:company?companyId:null,acceptedMembershipTerms:true,termsVersion:'2026-09-01'})});
describe('Free onboarding applies to the actual server Checkout entry point',()=>{
  beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2027-01-02T13:00:00Z'));fixture.profile='customer';fixture.companyType='customer';fixture.vehicleCount=0;fixture.existing=null;fixture.writes.length=0;fixture.stripe.length=0;vi.stubEnv('STRIPE_TAX_ENABLED','true');for(const key of ['OWNER_DRIVER','CUSTOMER_SHIPPER','SMALL_CARRIER','BROKER','GROWING_CARRIER','FLEET'])vi.stubEnv('STRIPE_PRICE_'+key,'price_fixture_'+key);});
  afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();});
  it('sends the exact same free trial end for all six eligible standard plans',async()=>{
    const plans=[['owner-driver','driver','sole_trader',0],['customer-shipper','customer','customer',0],['small-carrier','company_admin','standard',2],['broker','broker','standard',0],['growing-carrier','company_admin','standard',10],['fleet','company_admin','standard',20]] as const;
    for(const [plan,role,type,vehicles] of plans){fixture.profile=role;fixture.companyType=type;fixture.vehicleCount=vehicles;fixture.writes.length=0;fixture.stripe.length=0;const r=await checkout(request(plan));expect(r.status).toBe(200);expect((await r.json()).trialEndsAt).toBe('2027-03-31T23:00:00.000Z');expect(fixture.stripe.find(x=>x.path==='/checkout/sessions')?.params['subscription_data[trial_end]']).toBe(cutoff);expect(fixture.writes[0]).toMatchObject({plan_id:plan,status:'trialing',trial_ends_at:'2027-03-31T23:00:00.000Z'});}
  });
  it('extends an existing expired or shorter local trial without a paid Checkout session',async()=>{
    fixture.existing={id:'fixture-membership',status:'trialing',plan_id:'customer-shipper',trial_ends_at:'2026-12-03T00:00:00Z',stripe_customer_id:'cus_fixture'};
    const r=await checkout(request('customer-shipper'));expect(r.status).toBe(200);expect(fixture.stripe).toHaveLength(1);expect(fixture.stripe[0].params['subscription_data[trial_end]']).toBe(cutoff);
  });
  it('provisions free membership but makes zero Stripe calls in the final 48-hour window',async()=>{
    vi.setSystemTime(new Date('2027-03-30T00:00:00Z'));const r=await checkout(request('customer-shipper',false));expect(r.status).toBe(409);expect(await r.json()).toMatchObject({checkoutDeferred:true,trialEndsAt:'2027-03-31T23:00:00.000Z'});expect(fixture.stripe).toHaveLength(0);expect(fixture.writes[0]).toMatchObject({status:'trialing',trial_ends_at:'2027-03-31T23:00:00.000Z',stripe_customer_id:null});
  });
  it('starts ordinary disclosed membership only after the free cutoff, not another rolling trial',async()=>{
    vi.setSystemTime(new Date('2027-04-01T00:00:00Z'));const r=await checkout(request('customer-shipper',false));expect(r.status).toBe(200);expect((await r.json()).trialEndsAt).toBeNull();expect(fixture.stripe.find(x=>x.path==='/checkout/sessions')?.params).not.toHaveProperty('subscription_data[trial_end]');expect(fixture.writes[0]).toMatchObject({status:'pending',trial_ends_at:null});
  });
});

import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { verifyStripeWebhookSignature } from '../app/api/_lib/stripeServer';

const secret = 'whsec_test_xdrive';
const payload = JSON.stringify({ id: 'evt_test', type: 'checkout.session.completed' });

const headerFor = (timestamp: number, body = payload, signingSecret = secret) => {
  const signature = crypto.createHmac('sha256', signingSecret).update(`${timestamp}.${body}`, 'utf8').digest('hex');
  return `t=${timestamp},v1=${signature}`;
};

describe('Stripe webhook signature verification', () => {
  it('accepts a valid v1 signature inside the tolerance window', () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const timestamp = Math.floor(now / 1000);
    expect(verifyStripeWebhookSignature(payload, headerFor(timestamp), secret)).toBe(true);
    vi.restoreAllMocks();
  });

  it('rejects a modified body', () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const timestamp = Math.floor(now / 1000);
    expect(verifyStripeWebhookSignature(`${payload}x`, headerFor(timestamp), secret)).toBe(false);
    vi.restoreAllMocks();
  });

  it('rejects stale signed events', () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const staleTimestamp = Math.floor(now / 1000) - 301;
    expect(verifyStripeWebhookSignature(payload, headerFor(staleTimestamp), secret)).toBe(false);
    vi.restoreAllMocks();
  });
});

const billingFixture = vi.hoisted(() => ({ writes: [] as Array<{table:string; patch:Record<string,unknown>; key:string; value:unknown}>, inserted:0 }));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({
  isSupabaseAdminConfigured:true,
  supabaseAdmin:{from(table:string){
    return {
      insert: async()=>{billingFixture.inserted++; return {error:null};},
      update:(patch:Record<string,unknown>)=>({eq:async(key:string,value:unknown)=>{billingFixture.writes.push({table,patch,key,value});return {error:null};}}),
      select:()=>({eq:()=>({maybeSingle:async()=>({data:{status:'active',trial_ends_at:null},error:null})})})
    };
  }}
}));
import {POST as processBillingWebhook} from '../app/api/billing/webhooks/stripe/route';
const billingEvent=(type:string,object:Record<string,unknown>,livemode=true)=>{
  const body=JSON.stringify({id:'evt_billing_fixture',type,livemode,data:{object}});
  return new NextRequest('https://fixture.invalid/api/billing/webhooks/stripe',{method:'POST',headers:{'stripe-signature':headerFor(Math.floor(Date.now()/1000),body)},body});
};
const membershipWrites=()=>billingFixture.writes.filter(x=>x.table==='platform_membership_subscriptions');
describe('Signed Stripe Billing events from modern and legacy payloads',()=>{
  beforeEach(()=>{vi.stubEnv('STRIPE_BILLING_WEBHOOK_SECRET',secret);vi.stubEnv('STRIPE_SECRET_KEY','sk_live_fixture');billingFixture.writes.length=0;billingFixture.inserted=0;});
  afterEach(()=>vi.unstubAllEnvs());
  it('stores the current subscription-item period end when the provider omits the top-level field',async()=>{
    const period=1800000000;
    const r=await processBillingWebhook(billingEvent('customer.subscription.updated',{id:'sub_fixture',status:'active',customer:'cus_fixture',cancel_at_period_end:false,items:{data:[{current_period_end:period}]}}));
    expect(r.status).toBe(200);
    expect(membershipWrites()).toHaveLength(1);
    expect(membershipWrites()[0]).toMatchObject({key:'stripe_subscription_id',value:'sub_fixture',patch:{status:'active',current_period_end:new Date(period*1000).toISOString(),cancel_at_period_end:false}});
  });
  it('updates past-due and paid state for an exact modern invoice parent subscription, rather than marking it processed without changing the membership',async()=>{
    const invoice={id:'in_fixture',parent:{type:'subscription_details',subscription_details:{subscription:'sub_fixture'}}};
    expect((await processBillingWebhook(billingEvent('invoice.payment_failed',invoice))).status).toBe(200);
    expect((await processBillingWebhook(billingEvent('invoice.paid',invoice))).status).toBe(200);
    expect(membershipWrites().map(x=>[x.value,x.patch.status])).toEqual([['sub_fixture','past_due'],['sub_fixture','active']]);
  });
  it('keeps legacy subscription event and invoice shapes supported',async()=>{
    expect((await processBillingWebhook(billingEvent('customer.subscription.updated',{id:'sub_fixture',status:'active',current_period_end:1800000000}))).status).toBe(200);
    expect((await processBillingWebhook(billingEvent('invoice.paid',{subscription:'sub_fixture'}))).status).toBe(200);
    expect(membershipWrites().map(x=>x.value)).toEqual(['sub_fixture','sub_fixture']);
    expect(membershipWrites()[0].patch.current_period_end).toBe(new Date(1800000000*1000).toISOString());
  });
  it('uses the earliest verified item window, and does not erase existing period when Stripe omits it',async()=>{
    expect((await processBillingWebhook(billingEvent('customer.subscription.updated',{id:'sub_fixture',status:'active',items:{data:[{current_period_end:1800000100},{current_period_end:1800000000}]}}))).status).toBe(200);
    expect(membershipWrites()[0].patch.current_period_end).toBe(new Date(1800000000*1000).toISOString());
    expect((await processBillingWebhook(billingEvent('customer.subscription.updated',{id:'sub_fixture',status:'active',items:{has_more:true,data:[{current_period_end:1900000000}]}}))).status).toBe(200);
    expect(membershipWrites()[1].patch).not.toHaveProperty('current_period_end');
  });
  it('fails closed for conflicting invoice parent and legacy subscription identities',async()=>{
    const invoice={subscription:'sub_fixture',parent:{type:'subscription_details',subscription_details:{subscription:'sub_other'}}};
    expect((await processBillingWebhook(billingEvent('invoice.paid',invoice))).status).toBe(500);
    expect(membershipWrites()).toHaveLength(0);
  });
  it('does not process a signed webhook when the server payment mode is unconfigured',async()=>{
    vi.stubEnv('STRIPE_SECRET_KEY','');
    const r=await processBillingWebhook(billingEvent('invoice.paid',{subscription:'sub_fixture'}));
    expect(r.status).toBe(503);expect(billingFixture.inserted).toBe(0);expect(membershipWrites()).toHaveLength(0);
  });
  it('does not apply even a signed test-mode payload to the live billing database',async()=>{
    const r=await processBillingWebhook(billingEvent('customer.subscription.updated',{id:'sub_fixture',status:'active',current_period_end:1800000000},false));
    expect(r.status).toBe(400);expect(billingFixture.inserted).toBe(0);expect(membershipWrites()).toHaveLength(0);
  });
});

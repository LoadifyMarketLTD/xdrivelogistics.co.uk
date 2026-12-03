import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const m=vi.hoisted(()=>({ token:vi.fn(),user:vi.fn(),profile:vi.fn(),rpc:vi.fn(),application:vi.fn(),acceptance:vi.fn(),flag:vi.fn(),legal:vi.fn(),stripe:vi.fn() }));
vi.mock('../app/api/_lib/supabaseAdmin',()=>({
  isSupabaseAdminConfigured:true,getBearerToken:m.token,
  supabaseValidator:{auth:{getUser:m.user}},
  supabaseAdmin:{rpc:m.rpc,from:(table:string)=>{
    if(table==='profiles')return {select:()=>({eq:()=>({maybeSingle:m.profile})})};
    if(table==='onboarding_applications')return {select:()=>({eq:()=>({maybeSingle:m.application})})};
    if(table==='registration_legal_acceptances')return {select:()=>({eq:()=>({eq:()=>({order:()=>({limit:()=>({maybeSingle:m.acceptance})})})})})};
    throw new Error('Unexpected table '+table);
  }},
}));
vi.mock('../app/api/_lib/platformFlags',()=>({getFeatureFlag:m.flag,getGlobalSettingNumber:vi.fn()}));
vi.mock('../app/api/_lib/commercialLegalReadiness',()=>({getCommercialLegalReadiness:m.legal,commercialLegalReadinessPayload:()=>({error:'Legal evidence required'})}));
vi.mock('../app/api/_lib/stripeCommercialReadiness',()=>({getStripeCommercialReadiness:m.stripe,stripeCommercialReadinessPayload:()=>({error:'Stripe required'})}));
import { PATCH as documents } from '../app/api/super-admin/compliance/documents/route';
import { PATCH as onboarding } from '../app/api/super-admin/onboarding/[id]/route';
const ACTOR='11111111-1111-4111-8111-111111111111',ID='22222222-2222-4222-8222-222222222222',OTHER='33333333-3333-4333-8333-333333333333';
const req=(path:string,body:unknown)=>new NextRequest('http://localhost'+path,{method:'PATCH',headers:{Authorization:'Bearer test-token','Content-Type':'application/json'},body:JSON.stringify(body)});
const doc=(body:unknown)=>documents(req('/api/super-admin/compliance/documents',body));
const app=(body:unknown,id=ID)=>onboarding(req('/api/super-admin/onboarding/'+id,body),{params:Promise.resolve({id})});
beforeEach(()=>{
  vi.resetAllMocks();vi.stubEnv('CONTEXT','production');vi.stubEnv('DEPLOY_PRIME_URL','');vi.stubEnv('URL','');
  m.token.mockReturnValue('test-token');m.user.mockResolvedValue({data:{user:{id:ACTOR}},error:null});
  m.profile.mockResolvedValue({data:{role:'owner',status:'active'},error:null});
  m.flag.mockResolvedValue(true);
  m.application.mockResolvedValue({data:{id:ID,user_id:OTHER,company_id:OTHER,account_type:'company_driver',status:'submitted'},error:null});
  m.legal.mockResolvedValue({ready:true,infrastructureAvailable:true});
  m.stripe.mockResolvedValue({ready:true,infrastructureAvailable:true});
});
afterEach(()=>vi.unstubAllEnvs());
describe('Document and onboarding review — actual HTTP handlers with controlled DB responses',()=>{
  it.each([['driver','approved'],['vehicle','approved'],['company','approved'],['identity','verified']])('approves %s only after matching canonical result',async(family,status)=>{
    m.rpc.mockResolvedValue({data:[{document_id:ID,new_status:status,old_status:'pending'}],error:null});
    const r=await doc({id:ID,documentFamily:family,action:'approve'});
    expect(r.status).toBe(200);expect(await r.json()).toMatchObject({status});
    expect(m.rpc).toHaveBeenCalledExactlyOnceWith('owner_review_compliance_document',{p_actor_user_id:ACTOR,p_document_family:family,p_document_id:ID,p_action:'approve',p_reason:null});
  });
  it('rejects and preserves the recorded reason',async()=>{
    m.rpc.mockResolvedValue({data:[{document_id:ID,new_status:'rejected'}],error:null});
    expect((await doc({id:ID,documentFamily:'driver',action:'reject',reason:' Invalid evidence '})).status).toBe(200);
    expect(m.rpc).toHaveBeenCalledExactlyOnceWith('owner_review_compliance_document',expect.objectContaining({p_reason:'Invalid evidence',p_action:'reject'}));
  });
  it('accepts an idempotent update request with zero new notifications',async()=>{
    m.rpc.mockResolvedValue({data:[{document_id:ID,new_status:'rejected',notification_count:0}],error:null});
    const r=await doc({id:ID,documentFamily:'identity',action:'request_update',reason:'Replace document'});
    expect(r.status).toBe(200);expect(await r.json()).toMatchObject({updateRequested:true,notificationCount:0});
    expect(m.rpc).toHaveBeenCalledExactlyOnceWith('owner_request_compliance_document_update',expect.objectContaining({p_document_id:ID,p_reason:'Replace document'}));
  });
  it.each([null,[],[{document_id:OTHER,new_status:'approved'}],[{document_id:ID,new_status:'rejected'}]])('does not claim document approval with an incomplete result %j',async(data)=>{
    m.rpc.mockResolvedValue({data,error:null});
    expect((await doc({id:ID,documentFamily:'driver',action:'approve'})).status).toBe(500);
  });
  it.each([null,[{document_id:ID,new_status:'rejected'}],[{document_id:ID,new_status:'rejected',notification_count:-1}]])('does not report an unconfirmed update request %j',async(data)=>{
    m.rpc.mockResolvedValue({data,error:null});
    expect((await doc({id:ID,documentFamily:'driver',action:'request_update',reason:'Replace document'})).status).toBe(500);
  });
  it('blocks a missing update reason and disabled document review before RPC',async()=>{
    expect((await doc({id:ID,documentFamily:'driver',action:'request_update'})).status).toBe(400);
    m.flag.mockResolvedValue(false);
    expect((await doc({id:ID,documentFamily:'driver',action:'approve'})).status).toBe(503);
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it.each([['approve','approved'],['reject','rejected'],['request_changes','request_changes']])('onboarding %s returns only verified status',async(action,status)=>{
    m.rpc.mockResolvedValue({data:[{onboarding_application_id:ID,status}],error:null});
    const r=await app({action,notes:'Reviewed evidence'});
    expect(r.status).toBe(200);expect(await r.json()).toEqual({success:true,onboardingApplicationId:ID,status});
    expect(m.rpc).toHaveBeenCalledExactlyOnceWith('review_onboarding_application_atomic',{p_application_id:ID,p_actor_user_id:ACTOR,p_action:action,p_notes:'Reviewed evidence'});
  });
  it.each([null,[],[{onboarding_application_id:OTHER,status:'approved'}],[{onboarding_application_id:ID,status:null}],[{onboarding_application_id:ID,status:'rejected'}]])('fails closed on incomplete onboarding approval %j',async(data)=>{
    m.rpc.mockResolvedValue({data,error:null});
    const r=await app({action:'approve'});expect(r.status).toBe(500);expect(await r.json()).not.toHaveProperty('success');
  });
  it('denies invalid identifier before reading application or RPC',async()=>{
    expect((await app({action:'approve'},'invalid')).status).toBe(400);expect(m.application).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();
  });
  it('does not approve a commercial application without signed legal evidence',async()=>{
    m.application.mockResolvedValue({data:{id:ID,user_id:OTHER,company_id:OTHER,account_type:'owner_driver'},error:null});
    m.acceptance.mockResolvedValue({data:null,error:null});
    expect((await app({action:'approve'})).status).toBe(409);expect(m.rpc).not.toHaveBeenCalled();
  });
  it.each([{role:'owner',status:'suspended'},{role:'admin',status:'active'}])('denies unauthorized mutations %j',async(profile)=>{
    m.profile.mockResolvedValue({data:profile,error:null});
    expect((await doc({id:ID,documentFamily:'driver',action:'approve'})).status).toBe(403);
    expect((await app({action:'reject'})).status).toBe(403);expect(m.rpc).not.toHaveBeenCalled();
  });
  it('denies Preview mutations without invoking any database RPC',async()=>{
    vi.stubEnv('CONTEXT','deploy-preview');
    expect((await doc({id:ID,documentFamily:'driver',action:'approve'})).status).toBe(403);
    expect((await app({action:'reject'})).status).toBe(403);expect(m.rpc).not.toHaveBeenCalled();
  });
});

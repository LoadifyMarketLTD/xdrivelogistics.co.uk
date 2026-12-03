import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  token: vi.fn(), getUser: vi.fn(), profile: vi.fn(), document: vi.fn(),
  from: vi.fn(), bucket: vi.fn(), sign: vi.fn(), audit: vi.fn(),
}));
vi.mock('../app/api/_lib/supabaseAdmin', () => ({
  isSupabaseAdminConfigured: true,
  getBearerToken: m.token,
  supabaseValidator: { auth: { getUser: m.getUser } },
  supabaseAdmin: { from: m.from, storage: { from: m.bucket } },
}));
vi.mock('../app/api/_lib/platformFlags', () => ({
  getFeatureFlag: vi.fn(), getGlobalSettingNumber: vi.fn(),
}));
import { POST } from '../app/api/super-admin/compliance/documents/route';
const ACTOR='11111111-1111-4111-8111-111111111111';
const ID='22222222-2222-4222-8222-222222222222';
const URL='https://storage.example.test/signed-test-object';
const request = (body: unknown = {id:ID,documentFamily:'driver'}) => new NextRequest(
  'http://localhost/api/super-admin/compliance/documents',
  {method:'POST',headers:{Authorization:'Bearer test-token','Content-Type':'application/json'},body:JSON.stringify(body)}
);
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv('CONTEXT','production'); vi.stubEnv('DEPLOY_PRIME_URL',''); vi.stubEnv('URL','');
  m.token.mockReturnValue('test-token');
  m.getUser.mockResolvedValue({data:{user:{id:ACTOR,email:'owner@example.test'}},error:null});
  m.profile.mockResolvedValue({data:{role:'owner',status:'active'},error:null});
  m.document.mockResolvedValue({data:{id:ID,doc_type:'insurance',file_path:'test/object.pdf'},error:null});
  m.audit.mockResolvedValue({error:null});
  m.sign.mockResolvedValue({data:{signedUrl:URL},error:null});
  m.bucket.mockReturnValue({createSignedUrl:m.sign});
  m.from.mockImplementation((table:string)=>{
    if(table==='profiles') return {select:()=>({eq:()=>({maybeSingle:m.profile})})};
    if(table==='owner_audit_log') return {insert:m.audit};
    if(['driver_documents','vehicle_documents','company_documents','driver_identity_documents'].includes(table)) {
      return {select:()=>({eq:()=>({maybeSingle:m.document})})};
    }
    throw new Error('Unexpected table '+table);
  });
});
afterEach(()=>vi.unstubAllEnvs());

describe('Secure document preview runtime authorization and audit',()=>{
  it.each([
    ['driver','driver_documents','driver-docs'],
    ['vehicle','vehicle_documents','vehicle-docs'],
    ['company','company_documents','onboarding-documents'],
    ['identity','driver_identity_documents','onboarding-documents'],
  ])('signs only the canonical %s bucket and audits before returning the URL',async(family,table,bucket)=>{
    const r=await POST(request({id:ID,documentFamily:family}));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({url:URL,expiresInSeconds:300});
    expect(m.from).toHaveBeenCalledWith(table);
    expect(m.bucket).toHaveBeenCalledWith(bucket);
    expect(m.sign).toHaveBeenCalledExactlyOnceWith('test/object.pdf',300);
    expect(m.audit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({actor_user_id:ACTOR,target_id:ID,target_type:family+'_document',action_type:'document_viewed'}));
  });
  it.each([{role:'admin',status:'active'},{role:'owner',status:'suspended'},{role:'owner'},null])('denies unauthorised profile %j before accessing documents',async(profile)=>{
    m.profile.mockResolvedValue({data:profile,error:null});
    expect((await POST(request())).status).toBe(403);
    expect(m.document).not.toHaveBeenCalled();expect(m.sign).not.toHaveBeenCalled();expect(m.audit).not.toHaveBeenCalled();
  });
  it('denies missing token and deploy-preview POST before signing',async()=>{
    m.token.mockReturnValueOnce(null);
    expect((await POST(request())).status).toBe(403);
    vi.stubEnv('CONTEXT','deploy-preview');
    expect((await POST(request())).status).toBe(403);
    expect(m.document).not.toHaveBeenCalled();expect(m.sign).not.toHaveBeenCalled();
  });
  it('rejects invalid family or identifier',async()=>{
    expect((await POST(request({id:ID,documentFamily:'unknown'}))).status).toBe(400);
    expect((await POST(request({id:'bad',documentFamily:'driver'}))).status).toBe(400);
    expect(m.document).not.toHaveBeenCalled();
  });
  it.each([null,'','https://other.example.test/file.pdf','https://storage.example.test/storage/v1/object/sign/vehicle-docs/test.pdf'])('rejects unsupported storage path %s',async(file_path)=>{
    m.document.mockResolvedValue({data:{id:ID,file_path},error:null});
    expect((await POST(request())).status).toBe(409);
    expect(m.sign).not.toHaveBeenCalled();expect(m.audit).not.toHaveBeenCalled();
  });
  it('does not expose a signed URL if the audit insert fails',async()=>{
    m.audit.mockResolvedValue({error:{message:'audit unavailable'}});
    const r=await POST(request());expect(r.status).toBe(500);
    expect(await r.text()).not.toContain(URL);
  });
  it('does not return success if storage signing fails',async()=>{
    m.sign.mockResolvedValue({data:null,error:{message:'storage unavailable'}});
    const r=await POST(request());expect(r.status).toBe(500);
    expect(await r.text()).not.toContain(URL);expect(m.audit).not.toHaveBeenCalled();
  });
});

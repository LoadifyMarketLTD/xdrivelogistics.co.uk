import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const cid = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const userId = '33333333-3333-4333-8333-333333333333';
const fixture = vi.hoisted(() => ({
  role: 'fleet_manager',
  companyStatus: 'active',
  membershipStatus: 'active',
  profile: { role: 'company_staff', status: 'active' } as Record<string,string> | null,
  validToken: true,
  tables: [] as string[],
  jobs: [] as Array<Record<string,unknown>>,
  bids: [] as Array<Record<string,unknown>>,
  blocked: new Set<string>(),
  legal: vi.fn(),
}));
vi.mock('../app/api/_lib/supabaseAdmin', () => {
  const admin = {
    auth: { getUser: async () => ({ data: { user: fixture.validToken ? {id: userId} : null }, error: null }) },
    from: (table: string) => {
      fixture.tables.push(table);
      const filters: Record<string, unknown> = {};
      let cursor="",limit=1000,ids:string[]|null=null;
      const q = {
        select: () => q, eq: (key:string,value:unknown) => {filters[key]=value;return q;},
        in: (key:string,values:string[])=>{if(key==="job_id")ids=values;return q;}, not: () => q, is: () => q, or: () => q,
        order: () => q, limit: (n:number)=>{limit=n;return q;},gt: (_key:string,value:string)=>{cursor=value;return q;},abortSignal:()=>q,
        maybeSingle: async () => ({
          data: table === 'company_memberships'
            ? filters.company_id === cid && filters.user_id === userId && filters.status === fixture.membershipStatus
              ? { company_id:cid, role_in_company:fixture.role, companies:{status:fixture.companyStatus} } : null
            : fixture.profile,
          error:null,
        }),
        then: (resolve: (x:unknown)=>unknown) => Promise.resolve({data:table==="jobs"?fixture.jobs.filter(row=>String(row.id)>cursor).slice(0,limit):table==="job_bids"?fixture.bids.filter(row=>row.company_id===filters.company_id&&(!ids||ids.includes(String(row.job_id)))):[],error:null}).then(resolve),
      };
      return q;
    },
  };
  return {supabaseAdmin:admin,supabaseValidator:admin,isSupabaseAdminConfigured:true,
    getBearerToken:(request:NextRequest)=>request.headers.get('authorization')?.replace('Bearer ','')};
});
vi.mock('../app/api/_lib/companyBlocks',()=>({
  getBlockedCounterpartyCompanyIds:async()=>({ids:fixture.blocked,error:null}),
  areCompaniesBlocked:async()=>({blocked:false,error:null}),
}));
vi.mock('../app/api/_lib/commercialLegalReadiness',()=>({
  getCommercialLegalReadiness:fixture.legal,
  commercialLegalReadinessPayload:()=>({error:'Legal agreement required'}),
}));
import { GET, POST } from '../app/api/marketplace/company/route';
const req=(companyId=cid,auth=true)=>new NextRequest('http://localhost/api/marketplace/company?view=loads&companyId='+companyId,{headers:auth?{authorization:'Bearer fixture'}:{}});
describe('Fleet Manager marketplace real route authorization',()=>{
  beforeEach(()=>{
    fixture.role='fleet_manager';fixture.companyStatus='active';fixture.membershipStatus='active';
    fixture.profile={role:'company_staff',status:'active'};fixture.validToken=true;
    fixture.tables=[];fixture.jobs=[];fixture.bids=[];fixture.blocked.clear();fixture.legal.mockReset();
  });
  it.each(['fleet_manager','owner','admin','dispatcher','member'])('returns authorized Loads for %s',async role=>{
    fixture.role=role;
    const response=await GET(req());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({view:'loads',rows:[]});
    expect(fixture.tables).toContain('jobs');
  });
  it.each(['viewer','driver','unknown'])('rejects %s',async role=>{
    fixture.role=role;expect((await GET(req())).status).toBe(403);
    expect(fixture.tables).not.toContain('jobs');
  });
  it('rejects cross-company access',async()=>{expect((await GET(req(other))).status).toBe(403);expect(fixture.tables).not.toContain('jobs');});
  it('rejects inactive membership',async()=>{fixture.membershipStatus='inactive';expect((await GET(req())).status).toBe(403);});
  it('rejects inactive company',async()=>{fixture.companyStatus='inactive';expect((await GET(req())).status).toBe(403);});
  it('rejects inactive or missing Fleet Manager profile',async()=>{
    fixture.profile={role:'company_staff',status:'inactive'};expect((await GET(req())).status).toBe(403);
    fixture.profile=null;expect((await GET(req())).status).toBe(403);
  });
  it('rejects driver profile despite Fleet Manager membership',async()=>{fixture.profile={role:'driver',status:'active'};expect((await GET(req())).status).toBe(403);});
  it('rejects missing and invalid sessions',async()=>{
    expect((await GET(req(cid,false))).status).toBe(401);
    fixture.validToken=false;expect((await GET(req())).status).toBe(401);
  });
  it('keeps legal readiness gate for Fleet Manager quoting',async()=>{
    fixture.legal.mockResolvedValue({infrastructureAvailable:true,ready:false});
    const response=await POST(new NextRequest('http://localhost/api/marketplace/company',{
      method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},
      body:JSON.stringify({action:'submit_bid',companyId:cid,jobId:other,amount:100}),
    }));
    expect(response.status).toBe(409);
    expect(fixture.legal).toHaveBeenCalledOnce();
    expect(fixture.tables).not.toContain('job_bids');
  });
  it('restricts the complete register to authorized Company Admin membership',async()=>{
    const full=(id=cid,auth=true)=>new NextRequest('http://localhost/api/marketplace/company?view=loads&register=hercules&companyId='+id,{headers:auth?{authorization:'Bearer fixture'}:{}});
    expect((await GET(full())).status).toBe(403);
    expect(fixture.tables).not.toContain('jobs');
    fixture.role='admin';
    expect((await GET(full(other))).status).toBe(403);
    expect((await GET(full(cid,false))).status).toBe(401);
    fixture.profile={role:'company_staff',status:'inactive'};expect((await GET(full())).status).toBe(403);
    fixture.profile=null;expect((await GET(full())).status).toBe(403);
    expect(fixture.tables).not.toContain('jobs');
    fixture.profile={role:'company_staff',status:'active'};expect((await GET(full())).status).toBe(200);
  });
  it('executes authorized full register keyset search, blocks counterparties and counts before pagination',async()=>{
    fixture.role='admin';
    const common={company_id:other,status:'posted',exchange_visibility:'exchange',exchange_expires_at:null,pickup_city:'Blackburn',pickup_postcode:'BB1 1AA',delivery_city:'London',delivery_postcode:'SW1 1AA',budget_amount:10,currency:'GBP',vehicle_type:'luton',exchange_posted_at:'2026-12-21T10:00:00Z',companies:{name:'Member A'}};
    fixture.jobs=Array.from({length:302},(_,i)=>({...common,id:'job-'+String(i).padStart(4,'0'),pickup_city:i===301?'Unique collection':'Blackburn',pickup_time_slot:i===301?'ASAP':'12:00',company_id:i===300?'blocked-company':other}));
    fixture.blocked.add('blocked-company');
    fixture.bids=[{id:'quote-own',job_id:'job-0301',company_id:cid,status:'submitted'},{id:'quote-foreign',job_id:'job-0300',company_id:other,status:'submitted'}];
    const response=await GET(new NextRequest('http://localhost/api/marketplace/company?register=hercules&companyId='+cid+'&quickFilter=quoted_by_me&pageSize=10',{headers:{authorization:'Bearer fixture'}}));
    expect(response.status).toBe(200);
    const result=await response.json();
    expect(result.total).toBe(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({id:'job-0301',pickup_postcode:'BB1',pickupCoordinates:null,deliveryCoordinates:null});
    expect(result.summary).toMatchObject({live:301,urgent:1,quoted:1,postedValue:{amount:3010,currency:'GBP'}});
    expect(fixture.tables.filter(table=>table==='jobs').length).toBe(2);
  });
});

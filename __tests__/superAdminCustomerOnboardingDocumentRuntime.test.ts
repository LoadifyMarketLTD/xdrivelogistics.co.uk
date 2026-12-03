import {beforeEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
type Row=Record<string,unknown>;
const m=vi.hoisted(()=>({owner:vi.fn(),auth:vi.fn(),rpc:vi.fn(),tables:{} as Record<string,Record<string,unknown>[]>,errorTable:'',reads:[] as string[]}));
class Query {
 private conditions:((row:Row)=>boolean)[]=[];private max=Infinity;
 constructor(private table:string){m.reads.push(table);}
 select(){return this;}
 eq(key:string,value:unknown){this.conditions.push(row=>row[key]===value);return this;}
 order(){return this;}
 limit(value:number){this.max=value;return this;}
 result(){return {data:(m.tables[this.table]??[]).filter(row=>this.conditions.every(fn=>fn(row))).slice(0,this.max),error:m.errorTable===this.table?{message:'source unavailable'}:null};}
 maybeSingle(){const r=this.result();return Promise.resolve({...r,data:r.data[0]??null});}
 then<T>(resolve:(r:ReturnType<Query['result']>)=>T){return Promise.resolve(this.result()).then(resolve);}
}
vi.mock('../app/api/_lib/supabaseAdmin',()=>({isSupabaseAdminConfigured:true,supabaseAdmin:{from:(table:string)=>new Query(table),rpc:m.rpc,auth:{admin:{getUserById:m.auth}}}}));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner',()=>({verifyPlatformOwner:m.owner}));
import {GET} from '../app/api/super-admin/inspect/[entityType]/[entityId]/route';
const USER='11111111-1111-4111-8111-111111111111',COMPANY='22222222-2222-4222-8222-222222222222',APP='33333333-3333-4333-8333-333333333333',DOC='44444444-4444-4444-8444-444444444444',DRIVER='55555555-5555-4555-8555-555555555555',VEHICLE='66666666-6666-4666-8666-666666666666';
const dossier=(entityType:string,entityId:string)=>GET(new NextRequest('http://localhost/api/super-admin/inspect/'+entityType+'/'+encodeURIComponent(entityId)),{params:Promise.resolve({entityType,entityId})});
beforeEach(()=>{
 m.owner.mockResolvedValue({id:'owner'});m.auth.mockResolvedValue({data:{user:{id:USER,email:'fixture@example.test'}},error:null});m.rpc.mockResolvedValue({data:[],error:null});m.errorTable='';m.reads=[];
 m.tables={
 profiles:[{user_id:USER,full_name:'Fixture customer',role:'customer',company_id:COMPANY,status:'active'}],
 companies:[{id:COMPANY,name:'Fixture company',status:'active'}],company_memberships:[],drivers:[],
 onboarding_applications:[{id:APP,user_id:USER,company_id:COMPANY,account_type:'customer_shipper',status:'submitted',email:'fixture@example.test',completion_percentage:90,risk_status:'clear'}],
 driver_documents:[{id:DOC,driver_id:DRIVER,doc_type:'driving_licence',status:'approved',file_path:'private/file.pdf'}],
 vehicle_documents:[{id:DOC,vehicle_id:VEHICLE,doc_type:'insurance',status:'approved',file_path:'private/vehicle.pdf'}],
 company_documents:[{id:DOC,company_id:COMPANY,onboarding_application_id:APP,doc_type:'insurance',status:'approved',file_path:'private/company.pdf'}],
 driver_identity_documents:[{id:DOC,onboarding_application_id:APP,doc_type:'passport',verification_status:'verified',file_path:'private/identity.pdf'}]
 };
});
describe('Customer, onboarding and document dossiers',()=>{
 it('links customer to its own commercial company and onboarding',async()=>{const r=await dossier('customer',USER);expect(r.status).toBe(200);const b=await r.json();expect(b).toMatchObject({entityType:'customer',entityId:USER});expect(b.relationshipGroups.find((g:Row)=>g.id==='onboarding').rows[0]).toMatchObject({entityType:'onboarding',entityId:APP});});
 it('rejects non-customer identity on customer route',async()=>{m.tables.profiles[0].role='driver';expect((await dossier('customer',USER)).status).toBe(404);});
 it('links onboarding only to its own document families and applicant',async()=>{const r=await dossier('onboarding',APP);expect(r.status).toBe(200);const b=await r.json();expect(b.relationshipGroups.find((g:Row)=>g.id==='identity_docs').rows[0].entityId).toBe('identity:'+DOC);expect(b.relationshipGroups.find((g:Row)=>g.id==='company_docs').rows[0].entityId).toBe('company:'+DOC);expect(m.rpc).toHaveBeenCalledWith('get_missing_onboarding_documents',{p_application_id:APP});});
 it('does not report compliance clear if canonical check is unavailable',async()=>{m.rpc.mockResolvedValue({data:null,error:{message:'unavailable'}});const b=await(await dossier('onboarding',APP)).json();expect(b.sections.find((s:Row)=>s.id==='compliance').fields.find((f:Row)=>f.key==='missing_documents').value).toBe('Check unavailable');});
 it.each([['driver','driver',DRIVER,'approved'],['vehicle','vehicle',VEHICLE,'approved'],['company','company',COMPANY,'approved'],['identity','onboarding',APP,'verified']])('preserves %s document family and never leaks storage path',async(family,linkedType,linkedId,status)=>{const r=await dossier('document',family+':'+DOC);expect(r.status).toBe(200);const b=await r.json();expect(b).toMatchObject({entityType:'document',entityId:family+':'+DOC,stableId:DOC,status});expect(b.relationshipGroups[0].rows[0]).toMatchObject({entityType:linkedType,entityId:linkedId});expect(JSON.stringify(b)).not.toContain('private/');expect(r.headers.get('cache-control')).toBe('private, no-store');});
 it.each([DOC,'invalid:'+DOC,'driver:bad','driver:'+DOC+':extra'])('rejects ambiguous document identifier %s before DB reads',async(id)=>{expect((await dossier('document',id)).status).toBe(400);expect(m.reads).toEqual([]);});
 it('uses consistent document labels without changing identifiers or stored classifications',async()=>{
  const b=await(await dossier('document','vehicle:'+DOC)).json();
  expect(b.title).toBe('Motor Insurance');
  expect(b.sections[0].fields.find((f:Row)=>f.key==='doc_type')).toMatchObject({value:'Motor Insurance',copyValue:'insurance'});
  const c=await(await dossier('document','company:'+DOC)).json();
  expect(c.title).toBe('Insurance (category not specified)');
  const a=await(await dossier('onboarding',APP)).json();
  expect(a.subtitle).toBe('Customer Shipper');
  expect(a.relationshipGroups.find((g:Row)=>g.id==='identity_docs').rows[0].label).toBe('Passport');
 });
 it('retains the recorded reviewer reference when the reviewer has no name',async()=>{
  m.tables.profiles[0].full_name=null;m.tables.profiles[0].xd_id='XD-TEST';
  m.tables.driver_identity_documents[0].reviewed_by=USER;
  m.tables.onboarding_applications[0].reviewed_by=USER;
  for(const [type,id] of [['document','identity:'+DOC],['onboarding',APP]]){
   const b=await(await dossier(type,id)).json();
   expect(b.sections.find((s:Row)=>s.id==='review').fields.find((f:Row)=>f.key==='reviewer').value).toBe('XD-TEST');
  }
 });
 it('denies unauthorized dossier access before DB reads',async()=>{m.owner.mockResolvedValue(null);for(const [type,id] of [['customer',USER],['onboarding',APP],['document','driver:'+DOC]])expect((await dossier(type,id)).status).toBe(403);expect(m.reads).toEqual([]);});
});

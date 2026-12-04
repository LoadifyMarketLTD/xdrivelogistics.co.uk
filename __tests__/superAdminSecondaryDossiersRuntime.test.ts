import {beforeEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
type Row=Record<string,unknown>;
const m=vi.hoisted(()=>({owner:vi.fn(),tables:{} as Record<string,Record<string,unknown>[]>,errorTable:''}));
class Query {
 private conditions:((row:Row)=>boolean)[]=[];
 private start=0; private end=Infinity;
 constructor(private table:string){}
 select(){return this;}
 eq(key:string,value:unknown){this.conditions.push(row=>row[key]===value);return this;}
 in(key:string,values:unknown[]){this.conditions.push(row=>values.includes(row[key]));return this;}
 not(key:string,op:string,value:unknown){if(op!=='is')throw new Error('Unexpected operator');this.conditions.push(row=>row[key]!==value);return this;}
 order(){return this;}
 limit(n:number){this.end=this.start+n;return this;}
 range(from:number,to:number){this.start=from;this.end=to+1;return this;}
 result(){const rows=(m.tables[this.table]??[]).filter(row=>this.conditions.every(fn=>fn(row)));return {data:rows.slice(this.start,this.end),error:m.errorTable===this.table?{message:'source unavailable'}:null};}
 maybeSingle(){const r=this.result();return Promise.resolve({...r,data:r.data[0]??null});}
 then<T>(resolve:(r:ReturnType<Query['result']>)=>T){return Promise.resolve(this.result()).then(resolve);}
}
vi.mock('../app/api/_lib/supabaseAdmin',()=>({isSupabaseAdminConfigured:true,supabaseAdmin:{from:(table:string)=>new Query(table)}}));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner',()=>({verifyPlatformOwner:m.owner}));
import {GET as inspect} from '../app/api/super-admin/inspect/[entityType]/[entityId]/route';
import {GET as brokers} from '../app/api/super-admin/brokers/route';
const ID='11111111-1111-4111-8111-111111111111',COMPANY='22222222-2222-4222-8222-222222222222',INVOICE='33333333-3333-4333-8333-333333333333',LEGACY='44444444-4444-4444-8444-444444444444';
const req=(path:string)=>new NextRequest('http://localhost'+path);
const dossier=(entityType:string,entityId=ID)=>inspect(req('/api/super-admin/inspect/'+entityType+'/'+entityId),{params:Promise.resolve({entityType,entityId})});
beforeEach(()=>{
 m.owner.mockResolvedValue({id:'owner'});m.errorTable='';
 m.tables={
  companies:[{id:COMPANY,name:'Bound company',company_type:'standard',status:'active',created_at:'2026-11-01'},{id:LEGACY,name:'Legacy broker',company_type:'broker',status:'active',created_at:'2026-10-01'}],
  quotes:[{id:ID,company_id:COMPANY,status:'submitted',amount:15.25,currency:'GBP',customer_name:'Fixture customer',pickup_location:'A',delivery_location:'B',created_at:'2026-11-01'}],
  invoice_payment_history:[{id:ID,company_id:COMPANY,invoice_id:INVOICE,amount:15.25,currency:'GBP',settlement_method:'bank_transfer',external_reference:'TEST-PAY',note:'Recorded fixture',paid_at:'2026-11-01',created_at:'2026-11-01'}],
  invoices:[{id:INVOICE,invoice_number:'TEST-INV',payment_status:'partially_paid'}],
  onboarding_applications:[{id:'a',company_id:COMPANY,account_type:'broker_shipper',status:'approved'},{id:'b',company_id:COMPANY,account_type:'broker_shipper',status:'approved'},{id:'c',company_id:LEGACY,account_type:'broker_shipper',status:'approved'},{id:'d',company_id:'unbound',account_type:'broker_shipper',status:'submitted'}],
  jobs:[],company_memberships:[],
 };
});
describe('Secondary canonical dossiers and broker oversight',()=>{
 it('reads a quote and returns only its explicit linked company',async()=>{const r=await dossier('quote');expect(r.status).toBe(200);const body=await r.json();expect(body).toMatchObject({entityType:'quote',entityId:ID});expect(body.sections.map((s:Row)=>s.id)).toEqual(['identity','route','money']);expect(body.relationshipGroups[0].rows[0]).toMatchObject({entityType:'company',entityId:COMPANY});expect(r.headers.get('cache-control')).toBe('private, no-store');});
 it('reads recorded payment and explicitly separates related invoice state',async()=>{const r=await dossier('payment');expect(r.status).toBe(200);const body=await r.json();expect(body).toMatchObject({entityType:'payment',entityId:ID,reference:'TEST-PAY'});expect(body).not.toHaveProperty('status');expect(body.relationshipGroups[1].rows[0]).toMatchObject({entityType:'invoice',entityId:INVOICE,status:'partially_paid'});});
 it('returns 404 for missing records and 500 for a source error',async()=>{expect((await dossier('quote',INVOICE)).status).toBe(404);m.errorTable='invoice_payment_history';expect((await dossier('payment')).status).toBe(500);});
 it('counts explicit approved broker company bindings and legacy broker companies once',async()=>{const r=await brokers(req('/api/super-admin/brokers?limit=1'));expect(r.status).toBe(200);const body=await r.json();expect(body.pagination).toMatchObject({total:2,hasNextPage:true});expect(body.rows.map((x:Row)=>x.id)).toEqual([COMPANY]);const second=await brokers(req('/api/super-admin/brokers?limit=1&page=2'));expect((await second.json()).rows.map((x:Row)=>x.id)).toEqual([LEGACY]);});
 it('does not silently report an empty broker registry when the onboarding source fails',async()=>{m.errorTable='onboarding_applications';expect((await brokers(req('/api/super-admin/brokers'))).status).toBe(500);});
 it('does not disclose records to unauthorized callers',async()=>{m.owner.mockResolvedValue(null);for(const type of ['quote','payment'])expect((await dossier(type)).status).toBe(403);expect((await brokers(req('/api/super-admin/brokers'))).status).toBe(403);});
});

describe('Case ownership evidence',()=>{
 it('uses the same recorded operator reference in fields and linked records without inventing authority',async()=>{
  m.tables.platform_cases=[{id:ID,reference:'PC-TEST',title:'Test case',entity_type:'invoice',entity_id:INVOICE,assigned_to_user_id:LEGACY,created_by_user_id:COMPANY}];
  m.tables.platform_case_events=[];
  m.tables.profiles=[{user_id:LEGACY,full_name:'',xd_id:'XD-TEST',role:'operator'},{user_id:COMPANY,full_name:'Fixture creator',xd_id:'XD-CREATOR'}];
  const r=await dossier('case');expect(r.status).toBe(200);const b=await r.json();
  const fields=b.sections.find((s:Row)=>s.id==='ownership').fields;
  expect(fields.find((f:Row)=>f.key==='assigned_to').value).toBe('XD-TEST');
  expect(fields.find((f:Row)=>f.key==='created_by').value).toBe('Fixture creator');
  expect(b.relationshipGroups.find((g:Row)=>g.id==='users').rows.map((r:Row)=>r.label)).toEqual(['Assigned · XD-TEST','Created by · Fixture creator']);
 });
 it('preserves a recorded user ID if the profile is missing, without fabricating a profile link',async()=>{
  m.tables.platform_cases=[{id:ID,reference:'PC-TEST',title:'Test case',assigned_to_user_id:LEGACY}];
  const b=await(await dossier('case')).json();
  const fields=b.sections.find((s:Row)=>s.id==='ownership').fields;
  expect(fields.find((f:Row)=>f.key==='assigned_to').value).toBe(LEGACY);
  expect(fields.find((f:Row)=>f.key==='created_by').value).toBe('—');
  expect(b.relationshipGroups.find((g:Row)=>g.id==='users').rows).toEqual([]);
 });
});

describe('Invoice and canonical POD navigation',()=>{
 it('links the existing job POD independently of the invoice attachment snapshot',async()=>{
  m.tables.invoices=[{id:INVOICE,invoice_number:'TEST-INV',job_id:ID,job_ref:'JOB-TEST',pod_required:false,pod_generated:false,pod_photos:[],signature:null}];
  m.tables.jobs=[{id:ID,title:'Fixture delivery',status:'delivered',load_ref:'LOAD-TEST'}];
  const r=await dossier('invoice',INVOICE);expect(r.status).toBe(200);const body=await r.json();
  const attachment=body.sections.find((s:Row)=>s.id==='pod');
  expect(attachment.description).toContain('this invoice only');
  expect(attachment.fields.find((f:Row)=>f.key==='generated').value).toBe('No');
  const related=body.relationshipGroups.find((g:Row)=>g.id==='pod');
  expect(related.title).toBe('Canonical job POD');
  expect(related.rows).toEqual([{entityType:'pod',entityId:ID,label:'Inspect canonical delivery evidence',reference:'LOAD-TEST',status:null}]);
 });
 it('does not invent a job POD destination for a missing canonical job',async()=>{
  m.tables.invoices=[{id:INVOICE,job_id:ID,pod_required:true,pod_generated:true}];m.tables.jobs=[];
  const r=await dossier('invoice',INVOICE);expect(r.status).toBe(200);expect((await r.json()).relationshipGroups.find((g:Row)=>g.id==='pod').rows).toEqual([]);
 });
 it('fails closed when the underlying job source is unavailable',async()=>{
  m.tables.invoices=[{id:INVOICE,job_id:ID}];m.errorTable='jobs';
  expect((await dossier('invoice',INVOICE)).status).toBe(500);
 });
});

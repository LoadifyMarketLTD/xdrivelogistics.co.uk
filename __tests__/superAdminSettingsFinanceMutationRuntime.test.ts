import {beforeEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
type Row=Record<string,unknown>;
const m=vi.hoisted(()=>({owner:vi.fn(),rpc:vi.fn(),write:vi.fn(),result:undefined as Row[]|null|undefined}));
vi.mock('../app/api/_lib/supabaseAdmin',()=>({isSupabaseAdminConfigured:true,supabaseAdmin:{rpc:m.rpc,from:(_table:string)=>({select:()=>({in:()=>Promise.resolve({data:m.result===undefined?m.write.mock.calls.at(-1)?.[1]:m.result,error:null})})})}}));
vi.mock('../app/api/super-admin/_lib/verifyPlatformOwner',()=>({verifyPlatformOwner:m.owner,isSuperAdminDeployPreviewReadOnly:()=>false}));
import {PATCH as settings} from '../app/api/super-admin/settings/route';
import {PATCH as reconcile} from '../app/api/super-admin/finance/invoices/[invoiceId]/reconcile/route';
const ACTOR='11111111-1111-4111-8111-111111111111',INVOICE='22222222-2222-4222-8222-222222222222';
const req=(body:unknown)=>new NextRequest('http://localhost/api/super-admin/test',{method:'PATCH',body:JSON.stringify({reason:'Verified change',...(body as object)}),headers:{'Content-Type':'application/json'}});
const global=(key:string,value:string)=>settings(req({section:'global',settings:[{key,value}]}));
const flags=(enabled:boolean)=>settings(req({section:'feature-flags',flags:[{key:'document_review',enabled}]}));
const finance=()=>reconcile(req({reason:'Verified ledger evidence'}),{params:Promise.resolve({invoiceId:INVOICE})});
beforeEach(()=>{vi.resetAllMocks();m.owner.mockResolvedValue({id:ACTOR});m.result=undefined;m.rpc.mockImplementation(async(name,args)=>{if(name!=='owner_update_platform_configuration')throw Error('Unexpected RPC');const rows=args.p_changes.map((row:Row)=>args.p_section==='global'?{...row,updated_by:args.p_actor_user_id}:{key:row.key,is_enabled:row.enabled,updated_by:args.p_actor_user_id});m.write(args.p_section==='global'?'platform_settings':'platform_feature_flags',rows);return {data:[{section:args.p_section,updated_count:rows.length}],error:null};});});
describe('Settings and finance verification',()=>{
 it.each([['min_bid_interval_minutes','0'],['max_bids_per_job','25'],['vat_rate_default_pct','20.5'],['doc_expiry_warning_days','0'],['company_approval_required',' TRUE ']])('persists valid setting %s=%s',async(key,value)=>{expect((await global(key,value)).status).toBe(200);expect(m.write).toHaveBeenCalledWith('platform_settings',[expect.objectContaining({key,updated_by:ACTOR})]);});
 it.each([['max_bids_per_job',''],['max_bids_per_job','0'],['max_bids_per_job','-1'],['max_bids_per_job','2.5'],['exchange_auto_expire_hours','0'],['vat_rate_default_pct','101'],['doc_expiry_warning_days','NaN'],['company_approval_required','maybe']])('rejects invalid setting %s=%s before write',async(key,value)=>{expect((await global(key,value)).status).toBe(400);expect(m.write).not.toHaveBeenCalled();});
 it('rejects duplicate keys',async()=>{expect((await settings(req({section:'feature-flags',flags:[{key:'document_review',enabled:true},{key:'document_review',enabled:false}]}))).status).toBe(400);expect(m.write).not.toHaveBeenCalled();});
 it('preserves false and delegates actor to audited feature flag RPC',async()=>{expect((await flags(false)).status).toBe(200);expect(m.write).toHaveBeenCalledWith('platform_feature_flags',[expect.objectContaining({is_enabled:false,updated_by:ACTOR})]);});
 it.each([null,[],[{key:'document_review',is_enabled:true,updated_by:ACTOR}],[{key:'wrong_key',is_enabled:false,updated_by:ACTOR}]])('refuses unverified flag write %j',async(result)=>{m.result=result;expect((await flags(false)).status).toBe(500);});
 it('refuses unverified global settings write',async()=>{m.result=[];expect((await global('max_bids_per_job','25')).status).toBe(500);});
 it.each([['corrected',true],['verified',false]])('verifies finance result %s',async(result,changed)=>{m.rpc.mockResolvedValue({data:[{id:INVOICE,reconciliation_result:result,changed,reconciled_at:'2026-12-03T10:00:00Z',new_payment_status:'paid'}],error:null});expect((await finance()).status).toBe(200);expect(m.rpc).toHaveBeenCalledWith('owner_reconcile_invoice_payment_status',{p_actor_user_id:ACTOR,p_invoice_id:INVOICE,p_reason:'Verified ledger evidence'});});
 it.each([null,[],[{id:'wrong',reconciliation_result:'corrected',changed:true}],[{id:INVOICE,reconciliation_result:'verified',changed:true}]])('rejects unconfirmed reconciliation %j',async(data)=>{m.rpc.mockResolvedValue({data,error:null});expect((await finance()).status).toBe(500);});
 it('does not perform unauthorized writes or role mutations',async()=>{expect((await settings(req({section:'roles'}))).status).toBe(409);m.owner.mockResolvedValue(null);expect((await flags(true)).status).toBe(403);expect((await finance()).status).toBe(403);expect(m.write).not.toHaveBeenCalled();expect(m.rpc).not.toHaveBeenCalled();});
});

describe('Audited configuration recovery gates',()=>{
 it.each(['','    ','abcd'])('rejects invalid change reason %j without calling mutation',async(reason)=>{
  const res=await settings(req({section:'feature-flags',flags:[{key:'document_review',enabled:false}],reason}));
  expect(res.status).toBe(400);
  expect(m.rpc).not.toHaveBeenCalled();
 });
 it('does not fall back to direct writes if audited procedure fails',async()=>{
  m.rpc.mockResolvedValue({data:null,error:{code:'PGRST202',message:'procedure unavailable'}});
  expect((await flags(false)).status).toBe(500);
  expect(m.write).not.toHaveBeenCalled();
 });
 it('accepts verified unchanged configuration without claiming a mutation',async()=>{
  m.result=[{key:'document_review',is_enabled:false}];
  m.rpc.mockResolvedValue({data:[{section:'feature-flags',updated_count:0}],error:null});
  const res=await flags(false);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({success:true,updated:1,changed:0});
 });
 it('rejects an unexpected audited procedure response',async()=>{
  m.rpc.mockResolvedValue({data:[{section:'global',updated_count:1}],error:null});
  expect((await flags(false)).status).toBe(500);
 });
});
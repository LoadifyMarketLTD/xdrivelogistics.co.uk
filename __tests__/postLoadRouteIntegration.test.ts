import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const C='11111111-1111-4111-8111-111111111111';
const K='22222222-2222-4222-8222-222222222222';
const U='33333333-3333-4333-8333-333333333333';
const JOB='44444444-4444-4444-8444-444444444444';
const TARGET='55555555-5555-4555-8555-555555555555';
const DRIVER='66666666-6666-4666-8666-666666666666';
const VEHICLE='77777777-7777-4777-8777-777777777777';
const h=vi.hoisted(()=>({
  role:'admin' as string|null,activeRole:'fleet_manager',auth:true,missingKey:false,stopFailure:false,
  jobs:[] as Record<string,unknown>[],stops:[] as Record<string,unknown>[],events:[] as Record<string,unknown>[],
  inserts:0, groupMembers:0, eligible:true, legal:vi.fn(), stripe:vi.fn(), risk:vi.fn(), rpc:vi.fn()
}));
vi.mock('../app/api/_lib/supabaseAdmin',()=>({
  isSupabaseAdminConfigured:true,
  getBearerToken:(r:NextRequest)=>r.headers.get('authorization')?.startsWith('Bearer ')?'test-token':null,
  supabaseValidator:{auth:{getUser:async()=>({data:{user:h.auth?{id:U}:null},error:null})}},
  supabaseAdmin:{
    rpc:(name:string,args:unknown)=>h.rpc(name,args),
    from:(table:string)=>{
      let operation='read', body:unknown;
      const filters:Record<string,unknown>={};
      const run=()=>{
        const ok=(data:unknown=null,count?:number)=>({data,error:null,count});
        const matches=(r:Record<string,unknown>)=>Object.entries(filters).every(([k,v])=>r[k]===v);
        if(table==='company_memberships')return ok(h.role&&filters.company_id===C?{role_in_company:h.role}:null);
        if(table==='network_groups')return ok({id:TARGET,name:'Test group',allow_load_visibility:true});
        if(table==='network_group_members')return ok(null,h.groupMembers);
        if(table==='companies')return ok({id:TARGET,name:'Test carrier',status:'active'});
        if(table==='drivers')return ok(filters.company_id===C&&filters.id===DRIVER?{id:DRIVER,company_id:C,status:'active'}:null);
        if(table==='vehicles')return ok(filters.company_id===C&&filters.id===VEHICLE?{id:VEHICLE,company_id:C,status:'active',assigned_driver_id:DRIVER}:null);
        if(table==='jobs'){
          if(operation==='insert'){
            h.inserts++;
            const row: Record<string,unknown>={...(body as Record<string,unknown>),id:JOB};h.jobs.push(row);
            return ok({id:JOB,status:row.status,current_status:row.current_status});
          }
          if(operation==='delete'){h.jobs=h.jobs.filter(r=>!matches(r));h.stops=[];return ok();}
          if(operation==='update'){const row=h.jobs.find(matches);if(!row)return ok(null);Object.assign(row,body);return ok({id:row.id,status:row.status,current_status:row.current_status});}
          if(h.missingKey)return {data:null,error:{code:'42703',message:'creation_idempotency_key column missing'}};
          const row=h.jobs.find(matches);return ok(row?{id:row.id,status:row.status,current_status:row.current_status}:null);
        }
        if(table==='job_stops'){
          if(operation==='insert'){if(h.stopFailure)return {data:null,error:{message:'synthetic stop failure'}};h.stops.push(...body as Record<string,unknown>[]);return ok();}
          return ok(null,h.stops.filter(matches).length);
        }
        if(table==='job_tracking_events'){
          if(operation==='insert'){h.events.push({...body as Record<string,unknown>,id:'event-test'});return ok();}
          return ok(h.events.find(matches)??null);
        }
        throw Error('Unexpected DB table '+table);
      };
      const chain={
        select:()=>chain,eq:(k:string,v:unknown)=>{filters[k]=v;return chain;},limit:()=>chain,
        insert:(v:unknown)=>{operation='insert';body=v;return chain;},update:(v:unknown)=>{operation='update';body=v;return chain;},delete:()=>{operation='delete';return chain;},
        maybeSingle:async()=>run(),single:async()=>run(),
        then:(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown)=>Promise.resolve().then(run).then(resolve,reject)
      };
      return chain;
    }
  }
}));
vi.mock('../app/api/_lib/jobRouteMetrics',()=>({calculateJobRouteMetrics:async()=>null}));
vi.mock('../app/api/_lib/platformFlags',()=>({getFeatureFlags:async()=>new Map([['exchange_marketplace',true]]),getGlobalSettingNumber:async()=>72,getGlobalSettingBoolean:async()=>false}));
vi.mock('../app/api/_lib/commercialLegalReadiness',()=>({getCommercialLegalReadiness:h.legal,commercialLegalReadinessPayload:(error:string)=>({error})}));
vi.mock('../app/api/_lib/stripeCommercialReadiness',()=>({getStripeCommercialReadiness:h.stripe,stripeCommercialReadinessPayload:(error:string)=>({error})}));
vi.mock('../app/api/_lib/transportBuyerRisk',()=>({getTransportBuyerRiskSnapshot:h.risk,logTransportBuyerRiskBlockedEvent:vi.fn(),transportBuyerRiskBlockedPayload:()=>({error:'Risk blocked'})}));
vi.mock('../app/api/_lib/companyBlocks',()=>({areCompaniesBlocked:async()=>({error:null,blocked:false})}));
vi.mock('../app/api/_lib/operationalError',()=>({operationalError:(v:{status:number;message:string})=>Response.json({error:v.message},{status:v.status})}));
import { POST } from '../app/api/jobs/create/route';
const body={
 idempotencyKey:K,requireIdempotency:true,companyId:C,mode:'admin',publish:false,visibility:'private',
 pickupDateTime:'2026-12-05T09:00:00Z',pickupTimeSlot:'At 09:00',pickupTown:'Preston',pickupAddress:'Test Warehouse A',pickupPostcode:'PR1 1AA',
 collectionCompany:'Warehouse A',collectionContact:'Collection Test',collectionPhone:'00000000000',collectionEmail:'collection@example.test',collectionContactNotes:'Test gate A',
 deliveryDateTime:'2026-12-05T14:00:00Z',deliveryTimeSlot:'At 14:00',deliveryTown:'Leeds',deliveryAddress:'Test Warehouse B',deliveryPostcode:'LS1 1AA',
 deliveryCompany:'Warehouse B',deliveryContact:'Delivery Test',deliveryPhone:'00000000001',deliveryEmail:'delivery@example.test',deliveryContactNotes:'Test gate B',
 additionalStops:[{type:'delivery',address:'Test Crossdock',postcode:'M1 1AA',company:'Crossdock',email:'crossdock@example.test',contactNotes:'Test gate C',dateTime:'2026-12-05T11:00:00Z'}],
 vehicleLabel:'Luton Tail Lift',cargoLabel:'Pallets',pallets:2,palletType:'Euro',palletStackable:false,weightKg:100,
 tailLift:true,forklift:false,handball:false,adr:false,temperatureControlled:false,fragile:false,
 freightRequirements:['ADR','Fragile','Refrigerated / Chilled','FORS Gold'],publicQuoteNotes:'Public synthetic notes',executionInstructions:'Private synthetic notes',
 proximityAlertsEnabled:true,pickupAlertRadiusMiles:5,deliveryAlertRadiusMiles:10,documentChecklist:['POD'],
 operationalDetails:{bodyType:'Box',jobDescription:'Multi-Drop',notifyRadiusMiles:30}
};
const call=(overrides:Record<string,unknown>={},auth=true)=>POST(new NextRequest('https://example.invalid/api/jobs/create',{method:'POST',headers:auth?{Authorization:'Bearer test'}:{},body:JSON.stringify({...body,...overrides})}));
beforeEach(()=>{
 h.role='admin';h.activeRole='fleet_manager';h.auth=true;h.missingKey=false;h.stopFailure=false;h.jobs=[];h.stops=[];h.events=[];h.inserts=0;h.groupMembers=0;h.eligible=true;
 h.legal.mockReset().mockResolvedValue({infrastructureAvailable:true,ready:true});
 h.stripe.mockReset().mockResolvedValue({infrastructureAvailable:true,ready:true});
 h.risk.mockReset().mockResolvedValue({infrastructureAvailable:true,snapshot:{allowed:true}});
 h.rpc.mockReset().mockImplementation(async(name:string)=>({data:name==='driver_operational_eligibility'?[{eligible:h.eligible,vehicle_id:VEHICLE,blockers:h.eligible?[]:['test compliance blocker']}]:h.activeRole,error:null}));
});
describe('actual Post Load route with isolated in-memory database',()=>{
 it('persists private draft, all stop contacts and freight flags, audit and idempotent replay',async()=>{
  const first=await call();expect(first.status).toBe(201);expect(await first.json()).toMatchObject({job:{id:JOB,status:'draft'},idempotencyProtected:true,replayed:false});
  const row=h.jobs[0];expect(row).toMatchObject({company_id:C,exchange_visibility:'private',creation_idempotency_key:K,pallet_type:'Euro',pallet_stackable:false,exchange_posted_at:null,pickup_alert_radius_miles:5,delivery_alert_radius_miles:10});
  expect(String(row.special_requirements)).toContain('FORS Gold');expect(String(row.special_requirements)).toContain('ADR required');expect(String(row.special_requirements)).toContain('Temperature controlled');expect(String(row.special_requirements)).toContain('Fragile goods');
  const details=JSON.parse(String(row.load_details));expect(details.freightRequirements).toHaveLength(4);
  expect(details.stopContacts).toEqual([{sequence:1,company:'Warehouse A',email:'collection@example.test',contactNotes:'Test gate A'},{sequence:2,company:'Crossdock',email:'crossdock@example.test',contactNotes:'Test gate C'},{sequence:3,company:'Warehouse B',email:'delivery@example.test',contactNotes:'Test gate B'}]);
  expect(h.stops.map(s=>[s.sequence,s.company_name])).toEqual([[1,'Warehouse A'],[2,'Crossdock'],[3,'Warehouse B']]);
  expect(h.events).toHaveLength(1);
  const replay=await call();expect(replay.status).toBe(200);expect(await replay.json()).toMatchObject({job:{id:JOB},replayed:true,idempotencyProtected:true});
  expect(h.inserts).toBe(1);expect(h.stops).toHaveLength(3);expect(h.events).toHaveLength(1);
 });
 it('refuses unauthorized and cross-company requests before insertion',async()=>{
  expect((await call({},false)).status).toBe(401);expect((await call({companyId:TARGET})).status).toBe(403);
  h.role='member';expect((await call()).status).toBe(403);expect(h.inserts).toBe(0);
 });
 it('allows active scoped Fleet Manager and refuses an invalid membership RPC result',async()=>{
  h.role='fleet_manager';h.activeRole='suspended';expect((await call()).status).toBe(403);expect(h.inserts).toBe(0);
  h.activeRole='fleet_manager';expect((await call()).status).toBe(201);expect(h.rpc).toHaveBeenCalledWith('active_company_membership_role',{p_company_id:C,p_user_id:U});
 });
 it('rejects invalid stop contact email and unknown freight requirement before writes',async()=>{
  expect((await call({collectionEmail:'broken'})).status).toBe(400);
  expect((await call({freightRequirements:['unsupported']})).status).toBe(400);expect(h.inserts).toBe(0);
 });
 it('fails closed when strict idempotency is unavailable',async()=>{
  h.missingKey=true;expect((await call()).status).toBe(503);expect(h.inserts).toBe(0);
 });
 it('compensates on stop persistence failure without publishing',async()=>{
  h.stopFailure=true;expect((await call()).status).toBe(500);expect(h.jobs).toHaveLength(0);expect(h.events).toHaveLength(0);
 });
 it('rejects Direct Booking in a draft and empty private group on publication',async()=>{
  expect((await call({directBookingTarget:{type:'exchange_member',companyId:TARGET}})).status).toBe(400);
  expect((await call({publish:true,visibility:'private_group',visibilityGroupId:TARGET})).status).toBe(409);expect(h.inserts).toBe(0);
 });
 it('does not let publish=false create a posted exchange load bypassing legal checks',async()=>{
  expect((await call({publish:false,jobStatus:'posted',visibility:'exchange'})).status).toBe(400);
  expect((await call({publish:false,jobStatus:'posted',visibility:'private_group',visibilityGroupId:TARGET})).status).toBe(400);
  expect((await call({publish:false,jobStatus:'posted',visibility:'private',visibilityGroupId:TARGET})).status).toBe(400);
  expect((await call({publish:true,jobStatus:'draft',visibility:'exchange'})).status).toBe(400);
  expect(h.inserts).toBe(0);expect(h.legal).not.toHaveBeenCalled();
 });
 it('preserves legitimate private admin bookings without exposing them to exchange',async()=>{
  expect((await call({publish:false,jobStatus:'posted',visibility:'private',additionalStops:[]})).status).toBe(201);
  expect(h.jobs[0]).toMatchObject({status:'posted',exchange_visibility:'private',exchange_posted_at:null});
 });
 it('publishes only to an eligible private group and persists all ordered stops before publication',async()=>{
  h.groupMembers=1;
  const response=await call({publish:true,visibility:'private_group',visibilityGroupId:TARGET});
  expect(response.status).toBe(201);expect(h.jobs[0]).toMatchObject({status:'posted',exchange_visibility:'private_group',visibility_group_id:TARGET});
  expect(h.stops).toHaveLength(3);expect(h.events).toHaveLength(1);expect(h.legal).toHaveBeenCalled();
 });
 it('direct exchange booking retains explicit recipient and invokes both parties readiness checks',async()=>{
  const response=await call({publish:true,directBookingTarget:{type:'exchange_member',companyId:TARGET}});
  expect(response.status).toBe(201);expect(await response.json()).toMatchObject({directBooking:{type:'exchange_member',companyId:TARGET}});
  expect(h.jobs[0]).toMatchObject({status:'posted',exchange_visibility:'direct',direct_invite_company_id:TARGET});
  expect(h.legal).toHaveBeenCalledTimes(2);expect(h.stripe).toHaveBeenCalledTimes(2);
 });
 it('external booking persists agreed rate and contact with private awarded state',async()=>{
  const response=await call({publish:true,directBookingTarget:{type:'external_subcontractor',contactName:'Synthetic contact',companyName:'Synthetic company',email:'external@example.test',phone:'00000000000',agreedRate:120,paymentTerms:'14 days'}});
  expect(response.status).toBe(201);
  expect(h.jobs[0]).toMatchObject({status:'awarded',exchange_visibility:'private',agreed_rate:120,external_subcontractor_email:'external@example.test',payment_terms:'14 days'});
 });
 it('internal booking assigns only the canonical eligible driver and vehicle',async()=>{
  const response=await call({publish:true,directBookingTarget:{type:'internal_resource',driverId:DRIVER,vehicleId:VEHICLE}});
  expect(response.status).toBe(201);
  expect(h.jobs[0]).toMatchObject({status:'allocated',exchange_visibility:'private',assigned_driver_id:DRIVER,vehicle_id:VEHICLE,assigned_company_id:C});
 });
 it('internal booking refuses missing compliance and foreign resources before insertion',async()=>{
  h.eligible=false;
  expect((await call({publish:true,directBookingTarget:{type:'internal_resource',driverId:DRIVER,vehicleId:VEHICLE}})).status).toBe(409);
  expect((await call({publish:true,directBookingTarget:{type:'internal_resource',driverId:TARGET,vehicleId:VEHICLE}})).status).toBe(409);
  expect(h.inserts).toBe(0);
 });
 it('rejects publication when legal readiness is missing',async()=>{
  h.legal.mockResolvedValue({infrastructureAvailable:true,ready:false});
  expect((await call({publish:true,visibility:'exchange'})).status).toBe(409);expect(h.inserts).toBe(0);
 });
});

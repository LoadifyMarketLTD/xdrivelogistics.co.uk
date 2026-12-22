import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
const mocked = vi.hoisted(() => ({data: null as unknown}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/components/workspace/useCompanyWorkspaceData')>();
  return {...actual, useCompanyWorkspaceData:()=>mocked.data};
});
vi.mock('../app/admin/fleet/FleetPositionMap',()=>({default:()=> <div>Live map component</div>}));
import {matchesHerculesJobGroup} from '../app/components/workspace/hercules/jobs';
import OperationsDashboard from '../app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations';
import ShipperDashboard from '../app/components/workspace/hercules/original/routes/_app/-components/dashboards/shipper';
import DriverDashboard from '../app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver';
import type { WorkspaceDataState, WorkspaceJob, WorkspaceDatasetState } from '../app/components/workspace/useCompanyWorkspaceData';

const job=(id:string,company_id:string,status='posted',extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({
 id,company_id,status, pickup_location:id+'-pickup', delivery_location:'destination', pickup_datetime:null, delivery_datetime:null, vehicle_type:'van',
 created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T10:00:00Z',...extra,
});
const available=<T,>(data:T[]):WorkspaceDatasetState<T>=>({data,availability:'available',queryErrors:[],partialData:false,limitedData:false,successfulEmpty:data.length===0,requested:true});
function source(jobs:WorkspaceJob[]):WorkspaceDataState{
 return {companyId:'A',loading:false,error:'',partialData:false,queryErrors:[],surface:'broker',jobs,bids:[],drivers:[],vehicles:[],locations:[],driverDocuments:[],vehicleDocuments:[],invoices:[],datasets:{jobs:available(jobs),bids:available([]),drivers:available([]),vehicles:available([]),locations:available([]),driverDocuments:available([]),vehicleDocuments:available([]),invoices:available([])},refresh:async()=>{}};
}
describe('Hercules live workspace presentation',()=>{
 it('classifies the Jobs tabs by the canonical execution lifecycle without grouping exceptions as active',()=>{
   expect(matchesHerculesJobGroup({status:'awarded',assignedDriverId:null,awarded_carrier_company_id:'A'},'awaiting')).toBe(true);
   expect(matchesHerculesJobGroup({status:'in_transit',assignedDriverId:'d'},'live')).toBe(true);
   expect(matchesHerculesJobGroup({status:'delivered'},'completed')).toBe(true);
   expect(matchesHerculesJobGroup({status:'collection_failed',awarded_carrier_company_id:'A'},'exceptions')).toBe(true);
   expect(matchesHerculesJobGroup({status:'collection_failed',awarded_carrier_company_id:'A'},'active')).toBe(false);
   expect(matchesHerculesJobGroup({status:'draft'},'all')).toBe(true);
 });
 it('separates fleet and dispatch layouts and excludes work awarded to another company',()=>{
  const jobs=[job('ours','A','awarded',{awarded_carrier_company_id:'A'}),job('foreign','A','awarded',{awarded_carrier_company_id:'B'}),job('live','B','in_transit',{awarded_carrier_company_id:'A'})];
  mocked.data=source(jobs);
  const dispatch=renderToStaticMarkup(<OperationsDashboard focus="dispatch"/>);
  for(const label of ['Need a driver','Collections today','On the road','Exceptions','Available drivers','POD outstanding','Allocation queue','Driver board','Operational alerts','Live map component'])expect(dispatch).toContain(label);
  expect(dispatch).toContain('ours-pickup');expect(dispatch).not.toContain('foreign-pickup');
  const fleet=renderToStaticMarkup(<OperationsDashboard focus="fleet"/>);
  for(const label of ['Fleet utilisation','Vehicles active','Off road','Service due 21d','Documents expiring','Workshop and roadworthiness','Driver board'])expect(fleet).toContain(label);
  expect(fleet).not.toContain('Allocation queue');expect(fleet).toContain('Unavailable');
 });
 it('uses the complete shipper panel hierarchy and excludes another company',()=>{
  const jobs=[job('ours','A','posted'),job('foreign','B','in_transit'),job('active','A','in_transit')];
  const html=renderToStaticMarkup(<ShipperDashboard broker data={source(jobs)} quoteJobs={jobs} quoteCount={0} financialValue={null} marginValue={null} onOpen={()=>{}}/>);
  for(const name of ['Loads posted','Quotes to review','Active shipments','Delivered (14d)','Brokered revenue','Gross margin','Quotes awaiting your decision','My loads','Recent proof of delivery'])expect(html).toContain(name);
  expect(html).toContain('ours-pickup');expect(html).toContain('active-pickup');expect(html).not.toContain('foreign-pickup');
  expect(html).toContain('Unavailable');
 });
 it('does not expose commercial metrics to an employed driver and retains required POD',()=>{
  const active=job('live','A','in_transit',{assigned_driver_id:'d'});
  const complete=job('pod','A','completed',{assigned_driver_id:'d',pod_required:true,pod_generated:false});
  const html=renderToStaticMarkup(<DriverDashboard jobs={[active,complete]} current={active} currentAction={<button>Continue job</button>} readiness="Ready" metricUnavailable={false} refresh={()=>{}} loading={false}/>);
  for(const name of ['New assignments','Upcoming','Completed','Hours today','Current job','Proof of delivery outstanding','My schedule','GPS tracking','Continue job'])expect(html).toContain(name);
  expect(html).not.toContain('Brokered revenue');expect(html).not.toContain('Gross margin');expect(html).toContain('pod-pickup');
 });
 it('mounts Hercules in actual role entries and not only in a fixture',()=>{
  const read=(path:string)=>readFileSync(path,'utf8');
  const admin=read('app/components/workspace/AdminRoleDashboardHome.tsx');
  expect(admin).toContain('<OperationsDashboard focus="fleet"');
  expect(admin).toContain('<OperationsDashboard focus="dispatch"');
  expect(read('app/broker/BrokerDashboardHome.tsx')).toContain('<ShipperDashboard broker');
  expect(read('app/customer/CustomerDashboardHome.tsx')).toContain('<ShipperDashboard broker={false}');
  expect(read('app/driver/page.tsx')).toContain('<HerculesDriverDashboard');
 });
});

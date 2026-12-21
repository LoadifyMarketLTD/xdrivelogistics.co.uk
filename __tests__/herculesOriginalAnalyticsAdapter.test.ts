import {describe,expect,it} from 'vitest';
import {adaptAnalytics,analyticsWindow,type AnalyticsStop} from '../app/components/workspace/hercules/original/adapters/analytics-ops';
import {createWorkspaceDatasetState,type WorkspaceDataState,type WorkspaceJob,type WorkspaceBid} from '../app/components/workspace/useCompanyWorkspaceData';
import type {Agreement} from '../app/components/workspace/hercules/company-metrics';
import {herculesCompanyNav} from '../app/components/workspace/hercules/app-sidebar-navigation';
const now=Date.parse('2026-12-10T12:00:00Z');
const job=(id:string,extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({id,company_id:'buyer',awarded_carrier_company_id:'A',status:'delivered',pickup_location:'Blackburn',delivery_location:'Leeds',pickup_datetime:'2026-12-07T09:00:00Z',delivery_datetime:'2026-12-07T12:00:00Z',vehicle_type:'van',created_at:'2026-12-05T12:00:00Z',updated_at:'2026-12-07T12:00:00Z',client_name:'Client',...extra});
const agreement=(jobId:string,extra:Partial<Agreement>={}):Agreement=>({id:'agreement-'+jobId,job_id:jobId,supplier_company_id:'A',agreed_amount:100.25,currency:'GBP',agreement_status:'accepted',...extra});
const stop=(job_id:string,extra:Partial<AnalyticsStop>={}):AnalyticsStop=>({job_id,stop_type:'delivery',status:'completed',window_end:'2026-12-07T12:00:00Z',completed_at:'2026-12-07T11:59:00Z',...extra});
const bid=(id:string,company_id:string,status:string):WorkspaceBid=>({id,job_id:'1',company_id,status,amount:50,bid_price_gbp:50,created_at:'2026-12-07T09:00:00Z'});
function data(jobs:WorkspaceJob[],bids:WorkspaceBid[]=[]):WorkspaceDataState{
 const available=<T,>(rows:T[])=>createWorkspaceDatasetState<T>({requested:true,data:rows});
 return {companyId:'A',loading:false,error:'',partialData:false,queryErrors:[],surface:'carrier_operations',jobs,bids,invoices:[],drivers:[],vehicles:[],driverDocuments:[],vehicleDocuments:[],locations:[],refresh:async()=>{},datasets:{jobs:available(jobs),bids:available(bids),invoices:available([]),drivers:available([]),vehicles:available([]),driverDocuments:available([]),vehicleDocuments:available([]),locations:available([])}};
}
describe('physical Hercules Analytics XDrive adapter',()=>{
 it('deduplicates, scopes earned value and bid wins to the company, and measures actual delivery windows',()=>{
  const d=data([job('1'),job('1'),job('2',{client_name:'Second'}),job('foreign',{awarded_carrier_company_id:'B'}),job('posted',{company_id:'A',awarded_carrier_company_id:'B',status:'open'})],[bid('1','A','accepted'),bid('2','A','declined'),bid('3','B','accepted')]);
  const a=adaptAnalytics(d,[agreement('1'),agreement('1'),agreement('2',{agreed_amount:10}),agreement('foreign',{agreed_amount:999})],[stop('1'),stop('2',{completed_at:'2026-12-07T12:01:00Z'}),stop('foreign')],now);
  expect(a.totals).toMatchObject({jobs:2,valuePence:11025,onTimePct:50,quoteWinPct:50,loadsPosted:1});
  expect(a.lanes).toHaveLength(1);expect(a.lanes[0].avgRatePerMilePence).toBeNull();expect(a.counterparties).toHaveLength(2);
 });
 it('withholds unavailable, ambiguous, missing and non-GBP financial amounts, not zero',()=>{
  const d=data([job('1')]);expect(adaptAnalytics(d,[],null,now).totals.valuePence).toBeNull();
  expect(adaptAnalytics(d,[agreement('1',{currency:'EUR'})],null,now).totals.valuePence).toBeNull();
  expect(adaptAnalytics(d,[agreement('1'),agreement('1',{id:'other'})],null,now).totals.valuePence).toBeNull();
  expect(adaptAnalytics(d,[agreement('1',{agreed_amount:0})],[],now).totals.valuePence).toBe(0);
  expect(adaptAnalytics(d,[agreement('1')],[],now).totals.onTimePct).toBeNull();
 });
 it('rejects incomplete datasets and undated completed work',()=>{
  expect(analyticsWindow(data([job('1',{pickup_datetime:null})]),now).known).toBe(false);
  const d=data([job('1')]);d.datasets.jobs={...d.datasets.jobs,limitedData:true};expect(adaptAnalytics(d,[],[],now).known).toBe(false);
 });
 it('retains permission authority for the original Analytics route without taking over Excel reports',()=>{
  const g=[{id:'finance',label:'Finance',items:[{id:'reports',label:'Reports',href:'/admin/finance/reports'}]}];
  expect(herculesCompanyNav(g).flatMap(x=>x.items).map(x=>x.href)).toEqual(['/admin/finance/reports/analytics']);
  expect(herculesCompanyNav([])).toEqual([]);
 });
});

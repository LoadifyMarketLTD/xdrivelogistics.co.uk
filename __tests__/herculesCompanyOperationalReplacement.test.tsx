import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import OriginalDataTable from '../app/components/workspace/hercules/original/components/data-table';
import CompanyJobs from '../app/components/workspace/hercules/company-jobs';
import CompanyAlerts from '../app/components/workspace/hercules/company-alerts';
import type {HerculesJobsProps} from '../app/components/workspace/hercules/jobs';
import type {JobRow} from '../lib/jobs/jobOperationalContract';
import type {Agreement} from '../app/components/workspace/hercules/company-metrics';
import {jobNetValue,sortCompanyJobs} from '../app/components/workspace/hercules/company-jobs-model';
import {newestPositions,validGPS,stalePosition,liveMapPoints,companyLiveBookings} from '../app/components/workspace/hercules/live-map-model';
import type {WorkspaceLocation,WorkspaceDriver,WorkspaceJob} from '../app/components/workspace/useCompanyWorkspaceData';
vi.mock('../app/components/workspace/hercules/company',()=>({useAgreements:()=>({data:[],loading:false})}));
const now=Date.parse('2026-12-13T09:00:00Z');
const job=(id:string,day='2026-12-13'):JobRow=>({id,jobRef:'REF-'+id,status:'awarded',client:{name:'Client '+id},pickup:{location:'Leeds',date:day,time:'10:00'},delivery:{location:'York',date:day,time:'12:00'},vehicleType:'van',distanceMiles:'20 mi',createdAt:day,updatedAt:day,assignedDriverId:'d',awarded_carrier_company_id:'A'});
const agreement=(id:string,extra:Partial<Agreement>={}):Agreement=>({id:'agreement-'+id,job_id:id,supplier_company_id:'A',agreed_amount:20,currency:'GBP',agreement_status:'accepted',...extra});
const driver=(id:string):WorkspaceDriver=>({id,display_name:id,status:'active',availability_status:'available'});
const location=(id:string,extra:Partial<WorkspaceLocation>={}):WorkspaceLocation=>({id,driver_id:'d',job_id:'1',lat:53,lng:-2,recorded_at:'2026-12-13T08:55:00Z',...extra});
const execution=(id:string,driverId:string):WorkspaceJob=>({id,company_id:'A',status:'in_transit',pickup_location:'A',delivery_location:'B',pickup_datetime:null,delivery_datetime:null,vehicle_type:'van',assigned_driver_id:driverId,created_at:'2026-12-13',updated_at:'2026-12-13'});
const fn=()=>{};
describe('Hercules Company Admin operational replacement',()=>{
 it('uses only one verified net GBP agreement, rejects foreign or ambiguous prices',()=>{
  const a=agreement('1');expect(jobNetValue('1','A',[a,a])).toBe(20);expect(jobNetValue('1','A',[a,agreement('1',{supplier_company_id:'B',agreed_amount:999})])).toBe(20);expect(jobNetValue('1','A',[a,agreement('1',{id:'other'})])).toBeNull();expect(jobNetValue('1','A',[agreement('1',{currency:'EUR'})])).toBeNull();expect(jobNetValue('1',null,[a])).toBeNull();expect(jobNetValue('1','A',[agreement('1',{agreed_amount:0})])).toBe(0);
 });
 it('sorts globally before paging and keeps unknown values last',()=>{const rows=[job('1','2026-12-14'),job('2','2026-12-12'),job('3','')];expect(sortCompanyJobs(rows,{key:'collection',dir:'asc'},()=>null).map(j=>j.id)).toEqual(['2','1','3']);expect(sortCompanyJobs(rows,{key:'value',dir:'desc'},j=>j.id==='2'?100:j.id==='1'?0:null).map(j=>j.id)).toEqual(['2','1','3']);});
 it('renders the original Jobs columns and search without the legacy action column or expanded filters',()=>{
  const rows=[job('1')];const p:HerculesJobsProps&{allFilteredJobs:JobRow[];companyId:string|null}={allJobs:rows,allFilteredJobs:rows,companyId:'A',group:'active',onGroupChange:fn,filteredJobs:rows,page:0,perPage:20,totalFiltered:1,onPageChange:fn,searchTerm:'',statusFilter:'All',pickupFilter:'',deliveryFilter:'',dateFilter:'',customerFilter:'',driverFilter:'',drivers:[],onDriverFilterChange:fn,onSearchTermChange:fn,onStatusFilterChange:fn,onPickupFilterChange:fn,onDeliveryFilterChange:fn,onDateFilterChange:fn,onCustomerFilterChange:fn,onNewJob:fn,canCreateJob:false,onViewJob:fn,onDirectInvite:fn,onStatusChange:fn,onPostJob:fn,canManageJob:()=>false};
  const html=renderToStaticMarkup(<CompanyJobs {...p}/>);for(const v of ['My Jobs','Awaiting driver','On the road','Completed','Failed, partial or cancelled','Carrier / driver','Value','REF-1','Job, customer, carrier, driver','Job details','data-slot="table"'])expect(html).toContain(v);expect(html).not.toContain('hercules-jobs-actions');expect(html).not.toContain('>New Job<');expect(html).not.toContain('Filter by pickup location');
 });
 it('renders the actual original table with accessible sort and first/last navigation, with null values sorted last',()=>{
  const rows=[{id:'A',value:null},{id:'B',value:10},{id:'C',value:5}];
  const html=renderToStaticMarkup(<OriginalDataTable rows={rows} columns={[{key:'value',header:'Value',cell:r=>r.id,sortValue:r=>r.value}]} rowKey={r=>r.id} initialSort={{key:'value',dir:'asc'}} pageSize={1} pageIndex={0} boundaryControls/>);
  expect(html).toContain('aria-sort="ascending"');expect(html).toContain('aria-label="Pagination"');expect(html).toContain('>First<');expect(html).toContain('>Last<');expect(html).toMatch(/<td[^>]*>C<\/td>/);expect(html).not.toMatch(/<td[^>]*>A<\/td>/);
 });
 it('renders operational alerts without claiming unbacked acknowledgement or severity',()=>{const html=renderToStaticMarkup(<CompanyAlerts rows={[{id:'event',event_type:'compliance_documents_missing',entity_type:'vehicle',status:'sent',created_at:'2026-12-13T08:00:00Z',event_id:null,cta_href:'/admin/documents'}]} role="admin" loading={false} error="" available dateRange="7d" since={now-7*86400000} onDateRange={fn} onRefresh={fn}/>);for(const v of ['Operational Alerts','Open alerts','Failed','In progress','Other updates','compliance documents missing','Open details','/admin/documents'])expect(html).toContain(v);expect(html).not.toMatch(/Acknowledge all|Critical|Simulated/);});
 it('chooses newest valid timestamp and flags old, invalid and future timestamps',()=>{const old=location('old',{recorded_at:'bad'}),fresh=location('fresh');expect(newestPositions([old,fresh]).get('d')).toEqual(fresh);expect(stalePosition(old,now)).toBe(true);expect(stalePosition(fresh,now)).toBe(false);expect(stalePosition(location('future',{recorded_at:'2026-12-14'}),now)).toBe(true);expect(validGPS(location('bad',{lat:999}))).toBe(false);});
 it('never plots a foreign driver or an unrelated job as live; available toggle only adds scoped drivers',()=>{const drivers=[driver('d'),driver('free')],locations=[location('ok'),location('bad',{driver_id:'stranger'}),location('free',{driver_id:'free',job_id:'historic'}),location('wrong',{driver_id:'d',job_id:'other',recorded_at:'2026-12-13T08:50:00Z'})];const rows=[execution('1','d')];expect(liveMapPoints(drivers,locations,rows,[driver('free')],false,now).map(p=>p.driverId)).toEqual(['d']);expect(liveMapPoints(drivers,locations,rows,[driver('free')],true,now).map(p=>[p.driverId,p.jobId])).toEqual([['d','1'],['free',null]]);expect(liveMapPoints(drivers,[location('wrong',{job_id:'other'})],rows,[],false,now)).toEqual([]);});
 it('lists owned active bookings and authorised execution only, independent of GPS availability',()=>{const own=execution('one','external'),foreign={...execution('foreign','outside'),company_id:'B'},assigned={...execution('assigned','d'),company_id:'B',assigned_company_id:'A'},closed={...execution('closed','d'),status:'delivered'};expect(companyLiveBookings([own,foreign,assigned,closed,own],'A').map(j=>j.id)).toEqual(['one','assigned']);expect(companyLiveBookings([own],null)).toEqual([])});
 it('uses actual route selection and keeps the base map even without GPS',()=>{const read=(p:string)=>readFileSync(p,'utf8');expect(read('app/admin/jobs/page.tsx')).toContain('companyAdmin?HerculesCompanyJobs');expect(read('app/components/workspace/ActionCentrePage.tsx')).toContain('?HerculesCompanyAlerts:HerculesActionCentre');expect(read('app/components/workspace/hercules/live-map.tsx')).toContain('<FleetPositionMap points={ready?points:[]}');expect(read('app/components/workspace/hercules/command-centre.tsx')).toContain('<FleetPositionMap points={ready');});
});

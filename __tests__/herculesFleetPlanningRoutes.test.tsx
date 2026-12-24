import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const state=vi.hoisted(()=>({data:{} as Record<string,unknown>}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'test',companyId:'a'}})}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>state.data}));
vi.mock('../app/components/workspace/useOperationsIntelligence',()=>({useOperationsIntelligence:()=>({futureByDriver:new Map()})}));
import Maintenance from '../app/admin/fleet/maintenance/page';
import FutureAvailability from '../app/admin/fleet/future-availability/page';
beforeEach(()=>{state.data={companyId:'a',drivers:[{id:'d',display_name:'Scoped driver',availability_status:'available'}],vehicles:[{id:'v',reg_plate:'SCOPED-VAN',assigned_driver_id:'d'}],vehicleDocuments:[{vehicle_id:'v',expiry_date:'2000-01-01'}],driverDocuments:[],jobs:[{id:'j',pickup_location:'SCOPED-PICKUP',pickup_datetime:'2099-01-01',status:'awarded'}],loading:false,error:'',partialData:false};});
describe('Original Hercules fleet planning registers',()=>{
 it('renders maintenance evidence and assigned driver',()=>{
  const html=renderToStaticMarkup(<Maintenance/>);
  expect(html).toContain('data-slot="table"');
  expect(html).toContain('SCOPED-VAN');
  expect(html).toContain('document expired');
  expect(html).toContain('Manage vehicle');
 });
 it('renders future schedule and available resources',()=>{
  const html=renderToStaticMarkup(<FutureAvailability/>);
  expect(html).toContain('data-slot="table"');
  expect(html).toContain('SCOPED-PICKUP');
  expect(html).toContain('Scoped driver');
 });
 it.each([Maintenance,FutureAvailability])('blocks stale tenant records and unavailable metrics',Page=>{
  state.data={...state.data,companyId:'b'};
  const html=renderToStaticMarkup(<Page/>);
  expect(html).not.toContain('SCOPED-VAN');
  expect(html).not.toContain('SCOPED-PICKUP');
  expect(html).not.toContain('Scoped driver');
  expect(html).toContain('Unavailable');
 });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const state=vi.hoisted(()=>({data:{} as Record<string,unknown>}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'test',companyId:'a'}})}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>state.data}));
import FleetJobsPage from '../app/admin/fleet/jobs/page';
const job=(id:string,carrier:string,status:string,extra={})=>({id,company_id:'a',awarded_carrier_company_id:carrier,status,pickup_location:id,delivery_location:'London',updated_at:'2026-12-01',...extra});
beforeEach(()=>{state.data={companyId:'a',drivers:[{id:'d',display_name:'Test driver'}],jobs:[job('OWN-WON','a','awarded'),job('FOREIGN-WON','b','awarded'),job('OWN-ALLOCATED','a','allocated',{assigned_driver_id:'d',vehicle_id:'v'}),job('OWN-COMPLETE','a','completed',{delivery_photos:['photo']})],loading:false,error:null};});
describe('Hercules Fleet Jobs',()=>{
 it('renders original table and preserves carrier scope and operational actions',()=>{
  const html=renderToStaticMarkup(<FleetJobsPage/>);
  expect(html).toContain('data-slot="table"');
  expect(html).toContain('OWN-WON');
  expect(html).not.toContain('FOREIGN-WON');
  expect(html).toContain('Allocate');
  expect(html).toContain('Reallocate');
  expect(html).toContain('Test driver');
  expect(html).toContain('1 photo/file(s)');
 });
 it('fails closed for stale company data',()=>{
  state.data={...state.data,companyId:'b'};
  const html=renderToStaticMarkup(<FleetJobsPage/>);
  expect(html).not.toContain('FOREIGN-WON');
  expect(html).not.toContain('OWN-WON');
  expect(html).toContain('Fleet job records unavailable or loading');
 });
});

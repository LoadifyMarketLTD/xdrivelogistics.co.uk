import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(()=>({data: {} as Record<string,unknown>, query:''}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),useSearchParams:()=>new URLSearchParams(state.query)}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:null})}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>state.data}));
import HerculesMyLoads from '../app/components/workspace/hercules/original/routes/_app/loads';
import BrokerLoadsPage from '../app/broker/loads/page';
import { CustomerLoadsOperationalPage } from '../app/customer/CustomerOperationalPages';
const dataset = (availability='available',partialData=false)=>({availability,partialData,limitedData:false,data:[],queryErrors:[],successfulEmpty:false,requested:true});
const job=(id:string,company_id:string,status:string)=>({id,company_id,status,pickup_location:'Bristol',pickup_postcode:'BS1',delivery_location:'London',delivery_postcode:'E1',pickup_datetime:null,delivery_datetime:null,client_name:'Test account',load_reference:id,vehicle_type:'van',budget_amount:200,created_at:'2026-12-01',updated_at:'2026-12-01'});
beforeEach(()=>{state.query='';state.data={companyId:'a',jobs:[job('OWN-POSTING','a','posted'),job('FOREIGN-POSTING','b','posted'),job('OWN-DRAFT','a','draft')],bids:[{id:'bid',job_id:'OWN-POSTING',status:'submitted',amount:100}],datasets:{jobs:dataset(),bids:dataset()},loading:false,error:'',refresh:vi.fn()};});
describe('Hercules original My Loads, operational route mounts',()=>{
  it.each([['broker',BrokerLoadsPage],['customer',CustomerLoadsOperationalPage]] as const)('renders the imported table and owned records in %s',(_role,Page)=>{
    const html=renderToStaticMarkup(<Page/>);
    expect(html).toContain('My Loads');
    expect(html).toContain('data-slot="table"');
    expect(html).toContain('Live postings');
    expect(html).toContain('Quotes to review');
    expect(html).toContain('OWN-POSTING');
    expect(html).toContain('OWN-DRAFT');
    expect(html).not.toContain('FOREIGN-POSTING');
    expect(html).not.toContain('xdrive-cx-load');
    expect(html).not.toContain('workspace-filter-rail');
  });
  it('honours a broker job deep-link and excludes unrelated records',()=>{
    state.query='job=OWN-POSTING';
    const html=renderToStaticMarkup(<HerculesMyLoads role="broker"/>);
    expect(html).toContain('OWN-POSTING');
    expect(html).not.toContain('OWN-DRAFT');
  });
  it('shows unavailable instead of zero for incomplete authoritative datasets',()=>{
    state.data={...state.data,datasets:{jobs:dataset('unavailable'),bids:dataset('available',true)},jobs:[],bids:[]};
    const html=renderToStaticMarkup(<HerculesMyLoads role="customer"/>);
    expect(html).toContain('Load data unavailable');
    expect(html).toContain('Unavailable');
    expect(html).toContain('Some load or quote records are unavailable or incomplete');
  });
  it('fails closed with no active company identity',()=>{
    state.data={...state.data,companyId:null};
    const html=renderToStaticMarkup(<HerculesMyLoads role="broker"/>);
    expect(html).not.toContain('OWN-POSTING');
    expect(html).not.toContain('FOREIGN-POSTING');
  });
});
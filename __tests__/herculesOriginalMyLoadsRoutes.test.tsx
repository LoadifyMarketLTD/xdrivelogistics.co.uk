import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(()=>({data: {} as Record<string,unknown>, query:''}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),useSearchParams:()=>new URLSearchParams(state.query)}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'test-user',companyId:'a',role:'company_staff',membershipRole:'viewer'}})}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>state.data}));
import HerculesMyLoads from '../app/components/workspace/hercules/original/routes/_app/loads';
import {Sheet} from '../app/components/workspace/hercules/original/components/ui/sheet';
import {OwnedLoadDetail} from '../app/components/workspace/hercules/original/routes/_app/-components/load-detail-sheet';
import type {WorkspaceJob,WorkspaceBid} from '../app/components/workspace/useCompanyWorkspaceData';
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
describe('Original load detail body',()=>{
  it('does not disclose unrelated quotes and preserves the owned booking actions',()=>{
    const load={...job('OWN-POSTING','a','posted'),booking_reference:'BOOK-123'} as WorkspaceJob;
    const bid=(id:string,job_id:string,name:string)=>({id,job_id,status:'submitted',amount:100,bid_price_gbp:100,companies:{name},created_at:'2026-12-01',company_id:'carrier'}) as WorkspaceBid;
    const html=renderToStaticMarkup(<Sheet><OwnedLoadDetail load={load} bids={[bid('1',load.id,'Owned quote'),bid('2','OTHER','FOREIGN QUOTE')]} quotesAvailable onClose={()=>{}} role="broker" canEdit canPost/></Sheet>);
    expect(html).toContain('BOOK-123');
    expect(html).toContain('Compare quotes (1)');
    expect(html).toContain('Owned quote');
    expect(html).not.toContain('FOREIGN QUOTE');
    expect(html).toContain('Quotes &amp; award');
    expect(html).toContain('Edit Job');
    expect(html).not.toContain('Repeat load');
  });
  it('permits repeat only when existing rebooking contract and permission allow it',()=>{
    const load=job('OWN-COMPLETED','a','completed') as WorkspaceJob;
    const props={load,bids:[],quotesAvailable:true,onClose:()=>{},role:'broker' as const,canEdit:false};
    expect(renderToStaticMarkup(<Sheet><OwnedLoadDetail {...props} canPost/></Sheet>)).toContain('Repeat load');
    expect(renderToStaticMarkup(<Sheet><OwnedLoadDetail {...props} canPost={false}/></Sheet>)).not.toContain('Repeat load');
  });
});

it.each(['broker','customer'] as const)('fails closed for %s when the active dataset belongs to a previous tenant',(role)=>{
  state.data={...state.data,companyId:'b'};
  const html=renderToStaticMarkup(<HerculesMyLoads role={role}/>);
  expect(html).not.toContain('FOREIGN-POSTING');
  expect(html).not.toContain('OWN-POSTING');
  expect(html).toContain('Load data unavailable');
});
describe('Company Admin original My Loads',()=>{
  it('mounts the original owned register and excludes foreign postings',()=>{
    const html=renderToStaticMarkup(<HerculesMyLoads role="admin"/>);
    expect(html).toContain('My Loads');
    expect(html).toContain('OWN-POSTING');
    expect(html).not.toContain('FOREIGN-POSTING');
    expect(html).toContain('Quotes to review');
  });
  it('keeps existing Company Admin action controls inside the original sheet',()=>{
    const load=job('OWN-POSTING','a','posted') as WorkspaceJob;
    const html=renderToStaticMarkup(<Sheet><OwnedLoadDetail load={load} bids={[]} quotesAvailable onClose={()=>{}} role="admin" canEdit canPost={false} adminActions={<button>Invite carrier</button>}/></Sheet>);
    expect(html).toContain('Review received quotes');
    expect(html).toContain('Open full job details');
    expect(html).toContain('Invite carrier');
    expect(html).not.toContain('Quotes &amp; award');
  });
});

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
const state=vi.hoisted(()=>({data:{} as Record<string,unknown>,query:''}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),useSearchParams:()=>new URLSearchParams(state.query)}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:null})}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>state.data}));
import BrokerJobsPage from '../app/broker/jobs/page';
import CustomerBookingsPage from '../app/customer/bookings/page';
import BrokerQuotesPage from '../app/broker/bids/page';
import CustomerQuotesPage from '../app/customer/quotes/CustomerQuotesCxPage';
import HerculesQuoteRegister from '../app/components/workspace/hercules/quote-register';
import { bookingMatches,isBooking } from '../app/components/workspace/hercules/booking-register';
import type { WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';
const dataset=(availability='available')=>({availability,partialData:false,limitedData:false,data:[],queryErrors:[],requested:true,successfulEmpty:false});
const job=(id:string,company_id:string,status:string,extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({id,company_id,status,pickup_location:'Bristol',pickup_postcode:'BS1',delivery_location:'London',delivery_postcode:'E1',pickup_datetime:null,delivery_datetime:null,client_name:'Customer',load_reference:id,vehicle_type:'van',budget_amount:200,created_at:'2026-12-01',updated_at:'2026-12-01',...extra});
beforeEach(()=>{state.query='';state.data={companyId:'a',jobs:[job('OWN-BOOKING','a','awarded',{awarded_carrier_company_id:'carrier'}),job('FOREIGN-BOOKING','b','awarded',{awarded_carrier_company_id:'carrier'}),job('OWN-POSTING','a','posted'),job('FOREIGN-POSTING','b','posted')],bids:[{id:'own-quote',job_id:'OWN-POSTING',status:'submitted',amount:100,created_at:'2026-12-01',companies:{name:'Own carrier'}},{id:'other-quote',job_id:'FOREIGN-POSTING',status:'submitted',amount:90,created_at:'2026-12-01',companies:{name:'Foreign carrier'}}],datasets:{jobs:dataset(),bids:dataset()},loading:false,error:'',refresh:vi.fn()};});
describe('Original Hercules operational booking and quote registers',()=>{
  it.each([BrokerJobsPage,CustomerBookingsPage])('renders booking table, KPI and correct tenant rows',Page=>{
    const html=renderToStaticMarkup(<Page/>);
    expect(html).toContain('Bookings');expect(html).toContain('Awaiting driver');expect(html).toContain('data-slot="table"');expect(html).toContain('OWN-BOOKING');expect(html).not.toContain('FOREIGN-BOOKING');expect(html).not.toContain('OWN-POSTING');expect(html).not.toContain('workspace-record-list');expect(html).not.toContain('workspace-filter-rail');
  });
  it('does not treat draft, unawarded cancellation or foreign work as a booking',()=>{
    expect(isBooking(job('draft','a','draft'))).toBe(false);expect(isBooking(job('cancel','a','cancelled'))).toBe(false);
    expect(isBooking(job('cancel-awarded','a','cancelled',{awarded_carrier_company_id:'carrier'}))).toBe(true);
    const allocated=job('allocated','a','allocated',{assigned_driver_id:'driver',vehicle_id:'vehicle'});
    expect(bookingMatches(allocated,'awaiting','broker')).toBe(false);expect(bookingMatches(allocated,'awarded','broker')).toBe(true);expect(bookingMatches(allocated,'awarded','customer')).toBe(false);
    expect(bookingMatches(allocated,'allocated','customer')).toBe(true);
  });
  it.each([BrokerQuotesPage,CustomerQuotesPage])('renders original quote register and excludes foreign bids',Page=>{
    const html=renderToStaticMarkup(<Page/>);
    expect(html).toContain('Quotes');expect(html).toContain('data-slot="table"');expect(html).toContain('OWN-POSTING');expect(html).toContain('Own carrier');expect(html).not.toContain('FOREIGN-POSTING');expect(html).not.toContain('Foreign carrier');expect(html).not.toContain('xdrive-cx-quote-card');expect(html).not.toContain('workspace-filter-rail');
  });
  it('renders the carrier-side quote register and refuses invented counts when unavailable',()=>{
    const html=renderToStaticMarkup(<HerculesQuoteRegister role="driver" rows={[]} stages={[]} available={false} loading={false} search="" onSearch={()=>{}} filters={[{value:'submitted',label:'Submitted'}]} value="submitted" onChange={()=>{}} selected={null} onSelect={()=>{}} onClose={()=>{}}/>);
    expect(html).toContain('Quote data unavailable');expect(html).toContain('Win rate');expect(html).toContain('Unavailable');
  });
  it('fails closed without active company identity',()=>{
    state.data={...state.data,companyId:null};
    expect(renderToStaticMarkup(<BrokerJobsPage/>)).not.toContain('OWN-BOOKING');
    expect(renderToStaticMarkup(<CustomerQuotesPage/>)).not.toContain('Own carrier');
  });
  it('keeps role-specific operational actions and route guard in the actual mounted routes',()=>{
    const b=readFileSync('app/components/workspace/hercules/booking-register.tsx','utf8');
    for(const token of ['<JobLiveTrackingPanel','<DriverInstructionPanel','<CompanyJobSheetPanel','/broker/compare-quotes?job=','/broker/pod-review','selected.company_id===data.companyId'])expect(b).toContain(token);
    const q=readFileSync('app/driver/quotes/page.tsx','utf8');
    for(const token of ["<ProtectedRoute allowedRoles={['driver']}>",'<HerculesQuoteRegister','fullDetailsRestricted','offersVerified&&','!pendingBookingOffer','/driver/won-work','archive_bidder','unarchive_bidder','handleWithdrawBid'])expect(q).toContain(token);
  });
});
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import OwnerDriverDashboard from '../app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver';
import type { ComponentProps } from 'react';
import type { WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';

const base: ComponentProps<typeof OwnerDriverDashboard> = {
  jobs:[],activeJobs:[],upcomingJobs:[],latestBookings:[],bids:[],jobsKnown:false,bidsKnown:false,
  loading:false,refresh:()=>{},summary:null,summaryLoading:false,commercialControls:null,alerts:null,
  availability:'unknown',futurePosition:null,futurePositionDate:null,vehicle:'Not recorded',memberNames:{},
};
describe('Owner Driver Hercules replacement',()=>{
  it('renders the original hierarchy, without inventing unavailable metrics',()=>{
    const html=renderToStaticMarkup(<OwnerDriverDashboard {...base}/>);
    for(const name of ['Matching loads','Live quotes','Win rate','Active jobs','Unpaid invoices','Rating','Loads near you','My position','My jobs','Submitted quotes','Alerts','This week','Reports &amp; statistics','Accounts payable','Latest bookings'])expect(html).toContain(name);
    expect(html).toContain('Assignment data unavailable or incomplete');
    expect(html).toContain('Quote dataset unavailable or incomplete');
  });
  it('renders the assigned job from the actual data contract and uses its real route',()=>{
    const job:WorkspaceJob={id:'job-123',company_id:'A',status:'in_transit',pickup_location:'TEST COLLECTION',delivery_location:'TEST DELIVERY',pickup_datetime:null,delivery_datetime:null,vehicle_type:'van',created_at:'2026-12-19T00:00:00Z',updated_at:'2026-12-19T00:00:00Z'};
    const html=renderToStaticMarkup(<OwnerDriverDashboard {...base} jobsKnown jobs={[job]} activeJobs={[job]} latestBookings={[job]}/>);
    expect(html).toContain('TEST COLLECTION');
    expect(html).toContain('/driver/jobs/job-123');
    expect(html).not.toContain('Assignment data unavailable or incomplete');
  });
  it('is mounted in the real driver page and schedule queries stay under the existing route guard',()=>{
    expect(readFileSync('app/driver/page.tsx','utf8')).toContain('<HerculesOwnerDriverDashboard');
    const availability=readFileSync('app/admin/driver-availability/page.tsx','utf8');
    expect(availability).toContain('<DriverAvailabilityContent /></ProtectedRoute>');
    expect(availability).toContain('scheduleAuthorized');
  });
});

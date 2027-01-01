import React from 'react';
import { describe,expect,it,vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import ShipperPodRegister from '../app/broker/ShipperPodRegister';
import { adaptBrokerAnalytics } from '../app/broker/broker-analytics-model';
import type { WorkspaceDataState, WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';

const job=(id:string,extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({id,company_id:'A',status:'delivered',pickup_location:'London',delivery_location:'Bristol',pickup_datetime:'2026-12-29T10:00:00Z',delivery_datetime:null,vehicle_type:'van',created_at:'2026-12-29T09:00:00Z',updated_at:'2026-12-29T09:30:00Z',...extra});
const evidence={pod_generated:true,delivery_photos:['private/opaque.jpg'],delivery_signature_data:'data:image/png;base64,AAAA',client_signature_name:'Recipient'};
const state=(jobs:WorkspaceJob[],companyId:string|null='A',partialData=false)=>({companyId,jobs,bids:[],loading:false,error:'',datasets:{jobs:{availability:'available',partialData,limitedData:false,queryErrors:[]}}} as unknown as WorkspaceDataState);
const render=(jobs:WorkspaceJob[],companyId:string|null='A',review=false)=>renderToStaticMarkup(<ShipperPodRegister workspace={state(jobs,companyId)} admittedEvidenceJobs={jobs} openingKey={null} error="" onEvidence={vi.fn()} onView={vi.fn()} onJob={vi.fn()} onRefresh={vi.fn()} renderReview={review?(id)=><span>Review {id}</span>:undefined}/>);
describe('4179 shipper route replacement',()=>{
  it('retains evidence before delivery and complete evidence after review rejection, without rendering storage paths',()=>{
    const html=render([job('pre',{...evidence,status:'in_transit',booking_reference:'PRE-EVIDENCE'}),job('rejected',{...evidence,broker_pod_review_status:'rejected',booking_reference:'REJECTED-COMPLETE'}),job('missing',{booking_reference:'MISSING-POD'})],'A',true);
    expect(html).toContain('Proof of Delivery');
    expect(html).toContain('PRE-EVIDENCE');expect(html).toContain('REJECTED-COMPLETE');
    expect(html.match(/View POD/g)).toHaveLength(2);
    expect(html).toContain('Review pre');
    expect(html).not.toContain('private/opaque.jpg');
    expect(html).not.toContain('data:image/png');
  });
  it('does not expose any evidence without a resolved tenant and does not render review controls without a callback',()=>{
    expect(render([job('a',{...evidence,booking_reference:'UNAUTHORIZED'})],null)).not.toContain('UNAUTHORIZED');
    expect(render([job('a',evidence)])).not.toContain('Review a');
  });
  it('binds the authenticated existing source routes and role-specific actions without legacy register controls',()=>{
    const source=(path:string)=>readFileSync(path,'utf8');
    expect(source('app/broker/pod-review/page.tsx')).toContain('<ShipperPodPage mode="broker"');
    expect(source('app/customer/documents/page.tsx')).toContain('<ShipperPodPage mode="customer"');
    const pod=source('app/broker/ShipperPodPage.tsx');
    expect(pod).toContain('/api/pod/signed-url?');expect(pod).toContain('/api/broker/pod-review/');
    expect(pod).toContain("method: 'PATCH'");expect(pod).toContain('customerMode?undefined:renderReview');
    expect(pod).toContain('Authorization: auth');expect(pod).not.toContain('PodDocumentsPage mode=');
    for(const role of ['broker','customer']){
      const diary=source('app/'+role+'/diary/page.tsx');
      expect(diary).toContain('<HerculesDiary');expect(diary).toContain('onOpen={openDiaryBooking}');
      expect(diary).toContain('CompanyJobSheetPanel');expect(diary).toContain('NativeSelect');
      expect(diary).not.toMatch(/cx-diary-|workspace-filter-rail|OperationalRegisterHeader/);
    }
    const tracking=source('app/customer/CustomerOperationalPages.tsx');
    expect(tracking).toContain('<OriginalLiveMap');expect(tracking).toContain('<HerculesTracking');
    expect(tracking).toContain('payload.job_id === job.id');
    expect(tracking).toContain('snapshot?.job_id!==job.id');
    expect(tracking).toContain('Number.isFinite(location.lat)');
    expect(tracking).toContain('mapDrivers={[]}');
    expect(source('app/broker/jobs/page.tsx')).toContain('role="broker" forceView={view}');
  });
  it('adapts broker analytics from owned jobs only, never borrowing carrier metrics or inventing money',()=>{
    const result=adaptBrokerAnalytics(state([job('a'),job('foreign',{company_id:'B'}),job('draft',{status:'draft'}),job('old',{pickup_datetime:'2026-10-01T10:00:00Z',created_at:'2026-10-01'})]),Date.parse('2026-12-30'));
    expect(result.perspective).toBe('broker');
    expect(result.known).toBe(true);expect(result.totals.jobs).toBe(1);
    expect(result.totals.valuePence).toBeNull();
    expect(result.totals.onTimePct).toBeNull();
    expect(result.totals.loadsPosted).toBe(1);
    expect(adaptBrokerAnalytics(state([job('a')],null)).known).toBe(false);
    expect(adaptBrokerAnalytics(state([job('a')],'A',true)).known).toBe(false);
  });
});
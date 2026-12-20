import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { adaptPod } from '../app/components/workspace/hercules/original/adapters/pod-ops';
import OriginalPod from '../app/components/workspace/hercules/original/routes/_app/pod';
import type { WorkspaceDataState, WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';
const job=(id:string,extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({id,company_id:'A',status:'delivered',pickup_location:'London',delivery_location:'Bristol',pickup_datetime:null,delivery_datetime:null,vehicle_type:null,created_at:'2026-12-12',updated_at:'2026-12-12',...extra});
const known={availability:'available',partialData:false,limitedData:false};
const workspace=(jobs:WorkspaceJob[],companyId:string|null='A',partialData=false)=>({companyId,jobs,loading:false,error:'',datasets:{jobs:{...known,partialData}}} as unknown as WorkspaceDataState);
const evidence={pod_generated:true,delivery_photos:['private/path.jpg'],delivery_signature_data:'data:image/png;base64,AAAA',client_signature_name:'Alice'};
describe('Hercules original POD page real-data binder',()=>{
  it('maps canonical evidence and never invents capture location or stop count',()=>{
    const w=workspace([job('a',evidence),job('b',{broker_pod_review_status:'rejected'}),job('c',{pod_required:false}),job('d',{status:'in_transit'})]);
    const m=adaptPod(w,'all','');
    expect(m.rows.map(p=>p.status)).toEqual(['complete','rejected','not_required']);
    expect(m.captured).toBe(1);
    expect(m.counts).toEqual({awaiting:1,not_required:1,disputed:1});
    expect(m.rows[0].photos).toEqual(['private/path.jpg']);
    expect(adaptPod(w,'disputed','').rows.map(p=>p.id)).toEqual(['b']);
    expect(adaptPod(w,'captured','alice').rows.map(p=>p.id)).toEqual(['a']);
  });
  it('does not expose rows without a resolved company and withholds total/export on incomplete data',()=>{
    expect(adaptPod(workspace([job('a')],null),'all','').rows).toEqual([]);
    expect(adaptPod(workspace([job('a')],'A',true),'all','').available).toBe(false);
  });
  it('renders the original header, KPI grid, sortable table and real evidence actions',()=>{
    const w=workspace([job('a',{...evidence,booking_reference:'XDL-REAL',client_name:'Actual customer'})]);
    const noop=()=>{};
    const html=renderToStaticMarkup(<OriginalPod workspace={w} openingKey={null} error="" onEvidence={noop} onView={noop} onJob={noop} onRefresh={noop}/>);
    for(const value of ['Proof of Delivery','XDL-REAL','Actual customer','Alice','Canonical POD complete','Evidence 1','View POD','Open Job Sheet','Location unavailable','POD complete','Export POD register'])expect(html).toContain(value);
    for(const value of ['Generated demo record','Captured this session','private/path.jpg','Drop 1 of'])expect(html).not.toContain(value);
  });
});
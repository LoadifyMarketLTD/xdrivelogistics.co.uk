import { describe, expect, it } from 'vitest';
import { companyPipeline, revenueTrend, insuranceActions, type Agreement } from '../app/components/workspace/hercules/company-metrics';
import type { WorkspaceJob, WorkspaceVehicle, WorkspaceDocument } from '../app/components/workspace/useCompanyWorkspaceData';

const now = new Date('2026-12-10T12:00:00Z');
const job = (id: string, status = 'delivered', extra: Partial<WorkspaceJob> = {}): WorkspaceJob => ({
  id, status, company_id: 'buyer', awarded_carrier_company_id: 'A', pickup_location: 'A', delivery_location: 'B',
  pickup_datetime: '2026-12-07T09:00:00Z', delivery_datetime: '2026-12-07T18:00:00Z', vehicle_type: 'van',
  created_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-07T18:00:00Z', ...extra,
});
const agreement = (jobId: string, extra: Partial<Agreement> = {}): Agreement => ({
  id: 'agreement-' + jobId, job_id: jobId, supplier_company_id: 'A', currency: 'GBP', agreement_status: 'accepted', agreed_amount: 100.25, ...extra,
});
describe('Hercules Company Admin revenue', () => {
  it('aggregates net effective agreements by collection week without duplication or foreign revenue', () => {
    const jobs = [job('1'), job('1'), job('2', 'completed', { pickup_datetime: '2026-12-06T23:59:00Z' }), job('foreign','delivered',{awarded_carrier_company_id:'B'}),job('live','in_transit')];
    const a = agreement('1');
    const series = revenueTrend(jobs, 'A', [a, a, agreement('2',{agreed_amount: 3.10}), agreement('1',{supplier_company_id:'B',agreed_amount:900}), agreement('foreign')], now)!;
    expect(series).toHaveLength(12);
    expect(series[11]).toEqual({ week:'2026-12-07', revenue:100.25, jobs:1 });
    expect(series[10]).toEqual({ week:'2026-11-30', revenue:3.1, jobs:1 });
    expect(series.reduce((total,w) => total+w.revenue,0)).toBeCloseTo(103.35);
  });
  it('distinguishes verified zero from inaccessible, unpriced, ambiguous, non-GBP and undated work', () => {
    expect(revenueTrend([], 'A', [], now)?.every(w => w.revenue === 0)).toBe(true);
    expect(revenueTrend([job('1')], 'A', [agreement('1',{agreed_amount:0})], now)?.[11].revenue).toBe(0);
    expect(revenueTrend([], null, [], now)).toBeNull();
    expect(revenueTrend([], 'A', null, now)).toBeNull();
    expect(revenueTrend([job('1')], 'A', [], now)).toBeNull();
    expect(revenueTrend([job('1')], 'A', [agreement('1'),agreement('1',{id:'second'})], now)).toBeNull();
    expect(revenueTrend([job('1')], 'A', [agreement('1',{currency:'EUR'})], now)).toBeNull();
    expect(revenueTrend([job('1','delivered',{pickup_datetime:null})], 'A', [agreement('1')], now)).toBeNull();
  });
});
describe('Hercules Company Admin work pipeline', () => {
  it('separates waiting, confirmed and on-road work with canonical ownership', () => {
    const s = companyPipeline([
      job('wait','awarded'), job('accepted','accepted',{assigned_driver_id:'d',vehicle_id:'v'}),
      job('assigned','assigned',{assigned_driver_id:'d',vehicle_id:'v'}), job('partial','accepted',{assigned_driver_id:'d',vehicle_id:null}),
      job('live','in_transit',{assigned_driver_id:'d'}), job('foreign','accepted',{assigned_driver_id:'d',awarded_carrier_company_id:'B'}),job('paid','paid'),
    ],'A');
    expect(s.waiting.map(j=>j.id)).toEqual(['wait','partial']);
    expect(s.confirmed.map(j=>j.id)).toEqual(['accepted']);
    expect(s.pendingAcceptance.map(j=>j.id)).toEqual(['assigned']);
    expect(s.live.map(j=>j.id)).toEqual(['live']);
    expect(s.active).toHaveLength(5);
    expect(companyPipeline([job('1')],null).active).toEqual([]);
    const projection = companyPipeline([job('allocated','allocated',{assigned_driver_id:'d'}),job('confirmed','accepted',{assigned_driver_id:'d'}),job('foreign','accepted',{assigned_driver_id:'d',awarded_carrier_company_id:'B'})],'A');
    expect(projection.pendingAcceptance.map(j=>j.id)).toEqual(['allocated']);
    expect(projection.confirmed.map(j=>j.id)).toEqual(['confirmed']);
  });
});
describe('Hercules Company Admin insurance reminders', () => {
  const vehicle: WorkspaceVehicle = { id:'v',reg_plate:'AB12 CDE',type:'van' };
  const doc = (id:string, doc_type:string, extra:Partial<WorkspaceDocument> = {}):WorkspaceDocument=>({id,doc_type,vehicle_id:'v',status:'approved',expiry_date:'2027-05-01',...extra});
  it('does not classify optional documents or stale replaced insurance as mandatory actions', () => {
    const r = insuranceActions('A',[vehicle],[doc('expired','insurance',{expiry_date:'2026-10-01'}),doc('new','insurance'),doc('mot','mot',{expiry_date:'2026-10-01'}),doc('optional','other',{status:'rejected'})],[{...doc('cargo','goods_in_transit'),company_id:'A'}],now);
    expect(r).toEqual({actions:[],cargoRecorded:true});
  });
  it('recognizes canonical motor insurance, missing required cover and known cargo actions, not other tenants', () => {
    const r = insuranceActions('A',[vehicle],[doc('foreign','insurance',{vehicle_id:'foreign'}),doc('mot','mot')],[{...doc('foreign','goods_in_transit'),company_id:'B'}],now)!;
    expect(r.actions).toHaveLength(1);
    expect(r.actions[0].key).toBe('v-motor');
    expect(r.cargoRecorded).toBe(false);
    expect(insuranceActions('A',[vehicle],[doc('motor','insurance')],[{...doc('cargo','goods_in_transit',{expiry_date:'2026-12-20'}),company_id:'A'}],now)?.actions[0].key).toBe('company-cargo');
    expect(insuranceActions('A',[],[],null,now)).toBeNull();
  });
});

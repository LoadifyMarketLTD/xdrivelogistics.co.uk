import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe,expect,it,vi } from 'vitest';
import { readFileSync } from 'node:fs';
import HerculesTracking from '../app/components/workspace/hercules/tracking';
import { trackingMetrics,trackingStageIndex,type TrackingRow } from '../app/components/workspace/hercules/tracking-model';
import type { WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';
const job=(status:string,extra:Partial<WorkspaceJob>={}):WorkspaceJob=>({id:'id-'+status,company_id:'c',status,pickup_location:'London',delivery_location:'Bristol',pickup_datetime:'2026-12-12T10:00:00Z',delivery_datetime:'2026-12-12T12:00:00Z',vehicle_type:'van',created_at:'2026-12-12T09:00:00Z',updated_at:'2026-12-12T09:00:00Z',...extra});
describe('Hercules Tracking actual milestone adaptation',()=>{
 it('does not mistake award for driver acceptance and maps canonical transport milestones',()=>{
  expect(trackingStageIndex(job('awarded'))).toBe(-1);expect(trackingStageIndex(job('allocated'))).toBe(0);
  expect(trackingStageIndex(job('on_my_way_to_pickup'))).toBe(1);expect(trackingStageIndex(job('collected'))).toBe(2);
  expect(trackingStageIndex(job('on_my_way_to_delivery'))).toBe(3);
 });
 it('never marks delivered without required POD evidence as fully complete',()=>{
  expect(trackingStageIndex(job('delivered'))).toBe(4);
  expect(trackingStageIndex(job('delivered',{pod_generated:true,delivery_photos:['photo'],delivery_signature_data:'data:image/png;base64,AAAA',client_signature_name:'Recipient'}))).toBe(5);
 });
 it('computes delay only from real fresh ETA; does not invent prediction or treat unavailable as zero',()=>{
  const rows:TrackingRow[]=[{job:job('in_transit'),delayed:true,etaFresh:true,etaAt:'2026-12-12T12:30:00Z'},{job:job('on_my_way'),delayed:false}];
  expect(trackingMetrics(rows,true)).toEqual({awaiting:1,road:1,late:1,delay:'30 min'});
  expect(trackingMetrics([{...rows[0],etaFresh:false}],true).delay).toBeNull();
  expect(trackingMetrics(rows,false)).toEqual({awaiting:null,road:null,late:null,delay:null});
 });
 it('renders source structure and real job details, search and empty states',()=>{
  const row={job:job('in_transit'),delayed:true};
  const html=renderToStaticMarkup(<HerculesTracking rows={[row]} allRows={[row]} available loading={false} search="" onSearch={vi.fn()} onRefresh={vi.fn()} selected={row.job.id} onOpen={vi.fn()} renderDetails={()=> <p>Actual job sheet</p>}/>);
  for(const text of ['Collection and Delivery Tracking','Awaiting collection','On the road','Running late','Avg delay','Operational milestones','POD due','ETA unavailable','Search tracking','Actual job sheet'])expect(html).toContain(text);
  expect(html).not.toContain('demo');
  for(const path of ['app/admin/freight-vision/page.tsx','app/customer/CustomerOperationalPages.tsx'])expect(readFileSync(path,'utf8')).toContain('<HerculesTracking');
 });
});

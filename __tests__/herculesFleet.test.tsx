import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import HerculesFleet from '../app/components/workspace/hercules/fleet';
import { fleetResourceMetrics } from '../app/components/workspace/hercules/fleet-model';
import type { WorkspaceDataState } from '../app/components/workspace/useCompanyWorkspaceData';

const known={availability:'available' as const,partialData:false,limitedData:false,queryErrors:[],requested:true,successfulEmpty:false,data:[]};
const data=(overrides:Partial<WorkspaceDataState>={}):WorkspaceDataState=>({
  companyId:'company-a', loading:false,error:'',partialData:false,queryErrors:[],surface:'fleet',refresh:vi.fn(),
  drivers:[{id:'d1',display_name:'Driver One',status:'active',availability_status:'available'},{id:'d2',display_name:'Driver Two',status:'active',availability_status:'available'}],
  vehicles:[{id:'v1',reg_plate:'XD12 ABC',type:'van',assigned_driver_id:'d1'},{id:'v2',reg_plate:'XD34 DEF',type:'van'}],
  jobs:[
    {id:'a',company_id:'company-z',awarded_carrier_company_id:'company-a',status:'in_transit',assigned_driver_id:'d1',pickup_datetime:'2026-12-10T10:00:00Z'},
    {id:'b',company_id:'company-z',awarded_carrier_company_id:'company-a',status:'in_transit',assigned_driver_id:'d1',pickup_datetime:'2026-12-10T11:00:00Z'},
    {id:'foreign',company_id:'company-z',awarded_carrier_company_id:'company-z',status:'in_transit',assigned_driver_id:'d2',pickup_datetime:'2026-12-10T10:00:00Z'}
  ],
  vehicleDocuments:[{id:'old',vehicle_id:'v1',doc_type:'mot',expiry_date:'2026-12-11',status:'approved'},{id:'new',vehicle_id:'v1',doc_type:'mot',expiry_date:'2027-12-11',status:'approved'},{id:'near',vehicle_id:'v2',doc_type:'mot',expiry_date:'2026-12-31',status:'approved'},{id:'other',vehicle_id:'v2',doc_type:'optional',expiry_date:'2026-12-01',status:'approved'}],
  locations:[],driverDocuments:[],bids:[],invoices:[],
  datasets:{jobs:{...known},bids:{...known},invoices:{...known},drivers:{...known},vehicles:{...known},driverDocuments:{...known},vehicleDocuments:{...known},locations:{...known}},
  ...overrides
} as WorkspaceDataState);
describe('Hercules Fleet original structure',()=>{
  it('counts unique actual company drivers on jobs, not duplicate jobs or other-company work',()=>{
    const m=fleetResourceMetrics(data(),new Date('2026-12-12T10:00:00Z'));
    expect(m.drivers).toBe(2);expect(m.onJob).toBe(1);expect(m.utilisation).toBe(50);
    expect(m.jobsByDriver.get('d1')?.size).toBe(2);expect(m.jobsByDriver.get('d2')).toBeUndefined();
  });
  it('reports renewed MOT correctly, does not treat optional documents or absent status as obligations',()=>{
    const m=fleetResourceMetrics(data(),new Date('2026-12-12T10:00:00Z'));
    expect(m.motDue).toBe(1);expect(m.activeVehicles).toBeNull();expect(m.offRoad).toBeNull();
  });
  it('distinguishes genuinely empty and unavailable or partial sources',()=>{
    const empty=data({drivers:[],jobs:[]});expect(fleetResourceMetrics(empty).utilisation).toBe(0);
    const partial=data();partial.datasets.jobs={...partial.datasets.jobs,partialData:true};
    expect(fleetResourceMetrics(partial).utilisation).toBeNull();
    expect(fleetResourceMetrics(data({loading:true})).drivers).toBeNull();
  });
  it('renders source KPI cards, actual Drivers register, and retained operational functions',()=>{
    const html=renderToStaticMarkup(<HerculesFleet data={data()} onNavigate={vi.fn()} onRefresh={vi.fn()}><section>Existing fleet allocation</section></HerculesFleet>);
    for(const val of ['Fleet and Driver Management','Drivers','Vehicles','Utilisation','Active vehicles','Off road / MOT due','Driving hours','Jobs (month)','Driver One','XD12 ABC','Unavailable','Existing fleet allocation','Search fleet resources'])expect(html).toContain(val);
    expect(html).not.toContain('demo');
    const route=readFileSync('app/admin/fleet/page.tsx','utf8');expect(route).toContain('<FleetControlDashboardHome');
    const adapter=readFileSync('app/components/workspace/FleetControlDashboardHome.tsx','utf8');expect(adapter).toContain('<HerculesFleet');expect(adapter).toContain('/admin/fleet/assignments');expect(adapter).toContain('Fleet resource register');
  });
});

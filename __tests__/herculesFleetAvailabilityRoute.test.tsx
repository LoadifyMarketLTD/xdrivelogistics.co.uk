import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const m=vi.hoisted(()=>({can:vi.fn(()=>true),run:vi.fn(),driver:{id:'driver',name:'Test Driver',company:'Own company',homeBase:'Not recorded',status:'available',weekAvailability:[true,false,false,false,false,false,false]}}));
vi.mock('../app/components/workspace/hercules/original/adapters/availability-ops',()=>({
  AvailabilityOpsProvider:({children}:{children:React.ReactNode})=>children,
  useOps:()=>({data:{drivers:[m.driver]},anchor:Date.parse('2026-12-20T12:00:00Z'),actor:{driverId:null},can:m.can,run:m.run})
}));
import FleetAvailabilityPage from '../app/admin/fleet/availability/page';
describe('Original Hercules fleet availability on operational route',()=>{
  it('renders original layout, status filters, search and seven daily toggles',()=>{
    m.can.mockReturnValue(true);
    const html=renderToStaticMarkup(<FleetAvailabilityPage/>);
    for(const label of ['Driver Availability','All drivers','Mon','Tue','Wed','Thu','Fri','Sat','Sun','Test Driver','On job','On break','Off duty','Not recorded'])expect(html).toContain(label);
    expect((html.match(/Toggle Test Driver availability/g)||[]).length).toBe(7);
    expect(html).toContain('hercules-original-surface');
    expect(html).not.toContain('Fleet availability matrix');
  });
  it('disables all seven mutations when capability is absent',()=>{
    m.can.mockReturnValue(false);
    const html=renderToStaticMarkup(<FleetAvailabilityPage/>);
    expect((html.match(/disabled=""/g)||[]).length).toBe(7);
  });
});
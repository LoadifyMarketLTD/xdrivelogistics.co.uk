import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const m = vi.hoisted(() => ({
  data: {companyId:'company',loading:false,error:'',drivers:[{id:'driver',display_name:'Test Driver',status:'active',availability_status:'available'}],vehicles:[],locations:[],jobs:[],driverDocuments:[],refresh:vi.fn()},
}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'user',companyId:'company',workspaceRole:'fleet_manager'},hasSupabaseSession:true})}));
vi.mock('../lib/supabaseClient',()=>({supabase:{auth:{getSession:vi.fn()}}}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:()=>m.data}));
vi.mock('../app/components/workspace/useFleetAvailabilityPresence',()=>({useFleetAvailabilityPresence:()=>({points:[],error:''})}));
vi.mock('../app/components/workspace/hercules/fleet-model',()=>({fleetKnown:()=>true}));
import FleetAvailabilityPage from '../app/admin/fleet/availability/page';
describe('Hercules original calendar mounted on Fleet Availability route',()=>{
  it('renders status cards, Monday-Sunday schedule, all slot controls, search and driver actions',()=>{
    const html=renderToStaticMarkup(<FleetAvailabilityPage/>);
    for(const label of ['Driver Availability','All drivers','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Test Driver','Manage','Fleet details'])expect(html).toContain(label);
    expect((html.match(/toggle availability/g)||[]).length).toBe(21);
    expect(html).toContain('Loading recurring weekly schedule');
    expect(html).not.toContain('Fleet availability matrix');
  });
});

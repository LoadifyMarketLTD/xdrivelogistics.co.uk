import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { WorkspaceRole } from '../lib/workspaceRole';
import type { WorkspaceDataState, WorkspaceDatasetState } from '../app/components/workspace/useCompanyWorkspaceData';
const state=vi.hoisted(()=>({role:'company_admin' as WorkspaceRole, data:null as WorkspaceDataState|null}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'u',role:'company_admin',workspaceRole:state.role,rawRole:'company_admin',membershipRole:'admin'}})}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:()=>{}}),useSearchParams:()=>new URLSearchParams()}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',async importOriginal=>({...await importOriginal<typeof import('../app/components/workspace/useCompanyWorkspaceData')>(),useCompanyWorkspaceData:()=>state.data}));
vi.mock('../app/components/workspace/CarrierOperationsDashboardHome',()=>({default:()=> <div data-legacy-carrier>Other carrier home</div>}));
vi.mock('../app/components/workspace/hercules/operations',()=>({default:({focus}:{focus:string})=> <div data-operations={focus}/> }));
import AdminRoleDashboardHome from '../app/components/workspace/AdminRoleDashboardHome';
const available=<T,>(data:T[]):WorkspaceDatasetState<T>=>({data,availability:'available',queryErrors:[],partialData:false,limitedData:false,successfulEmpty:data.length===0,requested:true});
const data=():WorkspaceDataState=>({companyId:'A',loading:false,error:'',partialData:false,queryErrors:[],surface:'carrier_operations',jobs:[],bids:[],drivers:[],vehicles:[],locations:[],driverDocuments:[],vehicleDocuments:[],invoices:[],datasets:{jobs:available([]),bids:available([]),drivers:available([]),vehicles:available([]),locations:available([]),driverDocuments:available([]),vehicleDocuments:available([]),invoices:available([])},refresh:async()=>{}});
describe('Exclusive Company Admin dashboard replacement at /admin',()=>{
  it('renders the real Hercules dashboard with every source section, without legacy registers or tabs',()=>{
    state.role='company_admin';state.data=data();
    const html=renderToStaticMarkup(<AdminRoleDashboardHome/>);
    for(const text of ['Company Dashboard','Quote win rate','Active jobs','Need a driver','Receivables','Overdue','Compliance actions','Revenue trend','Work pipeline','Driver confirmed','Alerts','All jobs','View all'])expect(html).toContain(text);
    expect(html).not.toMatch(/data-legacy-carrier|Company dashboard views|Operational registers|Reports &amp; suppliers|carrier-cx-dashboard-grid/);
    expect(html).toContain('hercules-company-dashboard');
  });
  it('keeps other authorised carrier and operations roles separate',()=>{
    state.data=data();
    for(const role of ['company_owner','carrier_admin'] as const){state.role=role;expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).toContain('data-legacy-carrier');}
    state.role='fleet_manager';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).toContain('data-operations="fleet"');
    state.role='dispatcher';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).toContain('data-operations="dispatch"');
    state.role='platform_owner';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).not.toContain('hercules-company-dashboard');
  });
});

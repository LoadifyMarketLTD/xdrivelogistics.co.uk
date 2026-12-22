import React from 'react';
import { readFileSync } from 'node:fs';
import { adaptCompanyDashboard } from '../app/components/workspace/hercules/original/adapters/company-dashboard';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { WorkspaceRole } from '../lib/workspaceRole';
import type { WorkspaceDataState, WorkspaceDatasetState } from '../app/components/workspace/useCompanyWorkspaceData';
const state=vi.hoisted(()=>({role:'company_admin' as WorkspaceRole, data:null as WorkspaceDataState|null}));
vi.mock('../app/components/AuthContext',()=>({useAuth:()=>({user:{id:'u',role:'company_admin',workspaceRole:state.role,rawRole:'company_admin',membershipRole:'admin'}})}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:()=>{}}),useSearchParams:()=>new URLSearchParams()}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',async importOriginal=>({...await importOriginal<typeof import('../app/components/workspace/useCompanyWorkspaceData')>(),useCompanyWorkspaceData:()=>state.data}));
vi.mock('../app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations',()=>({default:({focus}:{focus:string})=> <div data-operations={focus}/> }));
import AdminRoleDashboardHome from '../app/components/workspace/AdminRoleDashboardHome';
const available=<T,>(data:T[]):WorkspaceDatasetState<T>=>({data,availability:'available',queryErrors:[],partialData:false,limitedData:false,successfulEmpty:data.length===0,requested:true});
const data=():WorkspaceDataState=>({companyId:'A',loading:false,error:'',partialData:false,queryErrors:[],surface:'carrier_operations',jobs:[],bids:[],drivers:[],vehicles:[],locations:[],driverDocuments:[],vehicleDocuments:[],invoices:[],datasets:{jobs:available([]),bids:available([]),drivers:available([]),vehicles:available([]),locations:available([]),driverDocuments:available([]),vehicleDocuments:available([]),invoices:available([])},refresh:async()=>{}});
describe('Exclusive Company Admin dashboard replacement at /admin',()=>{
  it('renders the real Hercules dashboard with every source section, without legacy registers or tabs',()=>{
    state.role='company_admin';state.data=data();
    const html=renderToStaticMarkup(<AdminRoleDashboardHome/>);
    expect(html).not.toContain('data-hercules-company-owner-reporting');
    for(const text of ['Company Dashboard','Quote win rate','Active jobs','Need a driver','Receivables','Overdue','Compliance actions','Revenue trend','Work pipeline','Driver confirmed','Alerts','All jobs','View all'])expect(html).toContain(text);
    expect(html).not.toMatch(/data-legacy-carrier|Company dashboard views|Operational registers|Reports &amp; suppliers|carrier-cx-dashboard-grid/);
    expect(html).toContain('hercules-company-dashboard');
  });
  it('gives company owners the original dashboard with their reporting and keeps operations roles separate',()=>{
    state.data=data();
    for(const role of ['company_owner','carrier_admin'] as const){state.role=role;const html=renderToStaticMarkup(<AdminRoleDashboardHome/>);for(const text of ['data-hercules-company-dashboard','data-hercules-company-owner-reporting','Accounts Payable','Sub-contract Spend','Feedback in Last 90 Days'])expect(html).toContain(text);}
    state.role='fleet_manager';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).toContain('data-operations="fleet"');
    state.role='dispatcher';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).toContain('data-operations="dispatch"');
    state.role='platform_owner';expect(renderToStaticMarkup(<AdminRoleDashboardHome/>)).not.toContain('hercules-company-dashboard');
  });
  it('uses the physically transferred original dashboard, chart, cards, alert and job list',()=>{
    const source=readFileSync('app/components/workspace/hercules/company.tsx','utf8');
    expect(source).toContain('original/routes/_app/-components/dashboards/company');
    expect(source).toContain('original/routes/_app/dashboard');
    expect(readFileSync('app/admin/_hercules/CompanyDashboard.tsx','utf8')).toContain('workspace/hercules/company');
    const original=readFileSync('app/components/workspace/hercules/original/routes/_app/-components/dashboards/company.tsx','utf8');
    for(const v of ['grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6','<RevenueChart','<JobList','<AlertItem','<ProgressBar'])expect(original).toContain(v);
    expect(original).not.toContain('WorkspaceUI');
  });
  it('projects only authorised transport rows and does not fabricate ETA, alerts or unavailable totals',()=>{
    const job=(id:string,company:string)=>({id,company_id:'buyer',awarded_carrier_company_id:company,status:'in_transit',pickup_location:id,delivery_location:'Destination',pickup_datetime:null,delivery_datetime:null,vehicle_type:'van',created_at:'2026-12-01',updated_at:'2026-12-01'});
    const d=data();d.jobs=[job('OWN','A'),job('FOREIGN','B')];d.datasets.jobs=available(d.jobs);
    let model=adaptCompanyDashboard(d,{data:[],loading:false},[]);
    expect(model.k.active.map(j=>j.id)).toEqual(['OWN']);
    expect(model.k.active[0].etaAt).toBeNull();expect(model.k.active[0].dropCount).toBeNull();
    expect(model.k.activeCount).toBe('1');
    expect(model.selectableJobs.map(j=>j.id)).toEqual(['OWN']);
    d.datasets.invoices={...d.datasets.invoices,availability:'unavailable'};
    d.datasets.jobs={...d.datasets.jobs,availability:'unavailable'};
    model=adaptCompanyDashboard(d,{data:null,loading:false},null);
    expect(model.k.activeCount).toBeNull();expect(model.k.receivables).toBeNull();
    expect(model.k.active).toEqual([]);expect(model.selectableJobs).toEqual([]);expect(model.a.weeks).toBeNull();expect(model.alerts.complete).toBe(false);
  });
});

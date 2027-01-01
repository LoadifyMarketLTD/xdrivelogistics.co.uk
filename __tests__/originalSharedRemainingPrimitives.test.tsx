import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { ActionCard, ActionCentreList, ComplianceSummaryPanel, DateRangeSelector, FinancialSummaryPanel, FormSection, KpiCard, KpiGrid, OperationalFilterField, OperationalFilterInput, OperationalFilters, OperationalFilterSelect, OperationalLinkList, OperationalMetricList, OperationalPageLayout, ProgressSteps, QuickActions, SavedViewSelector, SettingsLayout, TwoColumn } from '../app/components/workspace/WorkspaceUI';
import { OriginalWorkspaceSurface } from '../app/components/workspace/hercules/original-workspace-surface';
const render=(children: ReactNode)=>renderToStaticMarkup(<OriginalWorkspaceSurface>{children}</OriginalWorkspaceSurface>);
describe('remaining original workspace primitives',()=>{
  it('keeps exact measured values, unavailable vs zero, caller trend and actual drill-down intent',()=>{
    const html=render(<KpiGrid><KpiCard label="Jobs" value={0} detail="No active jobs"/><KpiCard label="Unverified" value={null}/><KpiCard label="Income" value={<strong>£40</strong>} icon={<span>£</span>} trend={{direction:'up',delta:'+£15',sentiment:'positive',label:'since yesterday'}} onClick={()=>{}} ariaLabel="Open revenue"/><ActionCard label="Invoices" actionLabel="Review" description="Pending invoices" onClick={()=>{}}/></KpiGrid>);
    for(const x of ['grid-cols-2','xl:grid-cols-6','No active jobs','Unavailable','£40','+£15','since yesterday','Open revenue','Review','Pending invoices'])expect(html).toContain(x);
    expect((html.match(/data-workspace-kpi-card="true"/g)??[]).length).toBe(3);
    expect(html).not.toContain('+15%');
    expect(html).not.toContain('border-left');
  });
  it('retains real input/select/checkbox submission and clear controls without nested main',()=>{
    const html=render(<main><OperationalPageLayout maxWidth={1234} searchPanel={<OperationalFilters title="Actual filters" saveAsDefault onSaveAsDefaultChange={()=>{}} onSearch={()=>{}} onClear={()=>{}} footer={<span>Filter foot</span>}><OperationalFilterField label="Start date" htmlFor="from"><OperationalFilterInput id="from" type="date" value="2026-12-31" onChange={()=>{}} onClear={()=>{}}/></OperationalFilterField><OperationalFilterField label="State" htmlFor="state"><OperationalFilterSelect id="state" value="booked" onChange={()=>{}} options={[{value:'all',label:'All'},{value:'booked',label:'Booked'}]}/></OperationalFilterField></OperationalFilters>}><p>Actual results</p></OperationalPageLayout></main>);
    expect((html.match(/<main\b/g)??[]).length).toBe(1);
    for(const x of ['max-width:1234px','Actual filters','for="from"','type="date"','2026-12-31','aria-label="Clear field"','data-slot="native-select"','selected=""','type="checkbox"','checked=""','Save as Default','type="submit"','Search','Clear','Filter foot','Actual results'])expect(html).toContain(x);
    expect(html).not.toContain('xdrive-operational-filters');
  });
  it('preserves actual metrics, links, explicit empty summaries and non-interactive data',()=>{
    const html=render(<><FinancialSummaryPanel items={[{label:'Outstanding',detail:'Due in 7 days',value:'£120',color:'#123456',background:'#ffffff'}]}/><OperationalMetricList items={[{label:'Drivers',value:0}]}/><OperationalLinkList items={[{key:'a',label:'Recorded only',value:'0'},{key:'b',label:'Open record',meta:'Verified',onClick:()=>{}}]}/><ComplianceSummaryPanel total={4} rows={[{label:'Current',count:3,color:'#123456',background:'#ffffff',border:'#123456'}]}/><ComplianceSummaryPanel total={0} rows={[]}/><DateRangeSelector value="7d" onChange={()=>{}} options={[{value:'7d',label:'Last week'}]}/><SavedViewSelector value="open" onChange={()=>{}} options={[{value:'open',label:'Open'}]}/></>);
    for(const x of ['Outstanding','Due in 7 days','£120','Drivers','Recorded only','Open record','Verified','Current','75%','No compliance documents on record.','aria-label="Date range"','Last week','Saved view'])expect(html).toContain(x);
    expect(html).not.toContain('NaN');
  });
  it('keeps settings and form actions, step identity, explicit action-centre CTA and no invented route',()=>{
    const html=render(<SettingsLayout activeId="profile" navigation={[{id:'profile',label:'Profile',description:'Your details'},{id:'billing',label:'Billing'}]} onNavigate={()=>{}}><TwoColumn rightWidth="2fr"><FormSection title="Profile form" actions={<button type="submit">Save</button>}><input aria-label="Name"/></FormSection><QuickActions actions={[{label:'Refresh',onClick:()=>{},description:'Refresh data'}]}/></TwoColumn><ProgressSteps steps={['Pickup','Delivery']} currentIndex={1}/><ActionCentreList items={[{id:'case-1',title:'Case A',priority:'critical',status:'open',dueLabel:'Due today',entityLabel:'Job A',assigneeLabel:'Dispatcher',cta:{label:'Open authorized',href:'/admin/jobs/job-a'}},{id:'case-2',title:'Case B',priority:'low',status:'resolved'}]}/></SettingsLayout>);
    for(const x of ['Profile','Your details','Billing','aria-current="page"','Profile form','type="submit"','Name','Refresh data','--hercules-columns:minmax(0,1fr) 2fr','aria-current="step"','Case A','Critical','Open','Due today','Job A','Dispatcher','href="/admin/jobs/job-a"','Case B','Resolved'])expect(html).toContain(x);
    expect(html).not.toContain('href="/admin/action-centre"');
  });
});

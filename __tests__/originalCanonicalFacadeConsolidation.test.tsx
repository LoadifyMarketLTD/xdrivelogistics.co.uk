import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PageHeader from '../app/components/workspace/hercules/original/components/page-header';
import KpiCard from '../app/components/workspace/hercules/original/components/kpi-card';
import DataTable,{dataTableRowKeyActivates,dataTableRowClickActivates} from '../app/components/workspace/hercules/original/components/data-table';
describe('canonical original component consolidation',()=>{
  it('does not retain duplicate page, table, KPI, status or admin facade sources',()=>{
    for(const name of ['page-container','page-header','panel','empty','data-table','original-table','kpi-card','status-badge'])expect(existsSync('app/components/workspace/hercules/'+name+'.tsx')).toBe(false);
    for(const name of ['app-sidebar-navigation.ts','app-sidebar.css','app-sidebar.tsx','class-names.ts','company-metrics.ts','kpi-card.tsx','page-container.tsx','page-header.tsx','panel.tsx','progress-bar.tsx','sidebar.tsx','utils.ts'])expect(existsSync('app/admin/_hercules/'+name)).toBe(false);
    expect(existsSync('app/admin/_hercules/company-admin-home.tsx')).toBe(true);
    expect(existsSync('app/admin/_hercules/CompanyDashboard.tsx')).toBe(true);
  });
  it('preserves a single genuine register heading and the explicit marker slots',()=>{
    const html=renderToStaticMarkup(<PageHeader registerHeader titleAsSlot title={<h1>Actual supplied heading</h1>} eyebrow="Bookings" actions={<button type="button">Refresh</button>} toolbar={<span>Filter records</span>}/>);
    for(const text of ['<header','data-hercules-page-header="true"','data-xd-register-header="true"','data-hercules-eyebrow="true"','Actual supplied heading','Refresh','Filter records'])expect(html).toContain(text);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
  });
  it('keeps selectable KPI as real selected action and actual value wrapping',()=>{
    const html=renderToStaticMarkup(<KpiCard label="Completed" iconContent={<span>Icon</span>} value={12} selected onSelect={()=>{}} valueWrap/>);
    for(const text of ['<button','type="button"','aria-pressed="true"','Completed','12','break-words','focus-visible:'])expect(html).toContain(text);
  });
  it('preserves row keyboard activation but does not activate from an inner button or link',()=>{
    const row={} as EventTarget,cell={closest:()=>null} as unknown as EventTarget,innerButton={closest:()=>({})} as unknown as EventTarget;
    expect(dataTableRowKeyActivates('Enter',row,row)).toBe(true);
    expect(dataTableRowKeyActivates(' ',row,row)).toBe(true);
    expect(dataTableRowKeyActivates('Enter',innerButton,row)).toBe(false);
    expect(dataTableRowKeyActivates('Tab',row,row)).toBe(false);
    expect(dataTableRowClickActivates(cell,row)).toBe(true);
    expect(dataTableRowClickActivates(innerButton,row)).toBe(false);
    const html=renderToStaticMarkup(<DataTable rows={[{id:'job-1'}]} columns={[{key:'action',header:'Action',cell:()=> <button type="button">Open invoice</button>}]} rowKey={r=>r.id} onRowClick={()=>{}} resetPageOnSort={false}/>);
    expect(html).toContain('tabindex="0"');expect(html).toContain('Open invoice');
  });
});

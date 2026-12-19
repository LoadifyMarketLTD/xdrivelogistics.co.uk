import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import DashboardKpi from '../app/components/workspace/hercules/dashboard-kpi';
describe('Hercules dashboard KPI adapter',()=>{
 it('preserves unavailable data and metric context',()=>{
  const html=renderToStaticMarkup(<DashboardKpi label="Gross margin" value={null} detail="Revenue less cost"/>);
  expect(html).toContain('Unavailable'); expect(html).toContain('Revenue less cost');
 });
 it('keeps actionable metrics as buttons and preserves zero',()=>{
  const html=renderToStaticMarkup(<DashboardKpi label="Open loads" value={0} onClick={()=>{}}/>);
  expect(html).toContain('<button'); expect(html).toContain('>0</span>');
 });
});
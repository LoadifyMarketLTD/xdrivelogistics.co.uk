import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { Truck } from 'lucide-react';
import KpiCard from '../app/components/workspace/hercules/original/components/kpi-card';
import StatusBadge from '../app/components/workspace/hercules/original/components/status-badge';
import type { Tone } from '../app/components/workspace/hercules/original/lib/status';
const status = {
  "success": "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  "warning": "bg-amber-50 text-amber-800 ring-amber-600/25",
  "danger": "bg-red-50 text-red-700 ring-red-600/20",
  "info": "bg-cyan-50 text-cyan-800 ring-cyan-600/20",
  "primary": "bg-blue-50 text-blue-700 ring-blue-600/20",
  "neutral": "bg-slate-100 text-slate-600 ring-slate-500/20",
  "accent": "bg-orange-50 text-orange-800 ring-orange-600/25"
} as const;
const icons = {
  "success": "bg-emerald-50 text-emerald-600",
  "warning": "bg-amber-50 text-amber-600",
  "danger": "bg-red-50 text-red-600",
  "info": "bg-cyan-50 text-cyan-700",
  "primary": "bg-blue-50 text-blue-600",
  "neutral": "bg-slate-100 text-slate-600",
  "accent": "bg-orange-50 text-orange-600"
} as const;
const dots = {
  "success": "bg-emerald-500",
  "warning": "bg-amber-500",
  "danger": "bg-red-500",
  "info": "bg-cyan-500",
  "primary": "bg-blue-600",
  "neutral": "bg-slate-400",
  "accent": "bg-orange-500"
} as const;
describe('exact original 4179 status and KPI visual tones',()=>{
  it('uses all seven original literal palettes, original badge geometry, and exact explicit labels',()=>{
    for(const tone of Object.keys(status) as Tone[]){
      const badge=renderToStaticMarkup(<StatusBadge tone={tone} ariaLabel={'actual '+tone}>Status {tone}</StatusBadge>);
      for(const cl of status[tone].split(' '))expect(badge).toContain(cl);
      expect(badge).toContain(dots[tone]);
      expect(badge).toContain('rounded-md px-2 text-xs font-medium');
      expect(badge).toContain('aria-label="actual '+tone+'"');
      const item=renderToStaticMarkup(<KpiCard tone={tone} label={'Metric '+tone} value="0" icon={Truck}/>);
      for(const cl of icons[tone].split(' '))expect(item).toContain(cl);
      expect(item).toContain('min-w-0 whitespace-normal break-words text-[11px] font-medium');
      expect(item).not.toContain('truncate text-[11px] font-medium');
      expect(item).toContain('data-hercules-kpi-label');
    }
  });
  it('retains real callbacks, unavailability, exact original trend sentiment and hover, and arbitrary content',()=>{
    const html=renderToStaticMarkup(<KpiCard label="Late delivery" value={<strong>4</strong>} icon={Truck} delta={2.5} deltaGood={false} onClick={()=>{}} ariaLabel="Open late deliveries" sharedMetric/>);
    for(const s of ['text-red-600','2.5%','hover:shadow-blue-900/5','aria-label="Open late deliveries"','data-workspace-kpi-card="true"','type="button"'])expect(html).toContain(s);
    expect(renderToStaticMarkup(<KpiCard label="Unknown" value={null} icon={Truck}/>)).toContain('Unavailable');
  });
  it('contains scoped exact Tailwind 4.3.3 generated utilities without another global property reset',()=>{
    const css=readFileSync('app/components/workspace/hercules/original/hercules-source-scoped.css','utf8');
    const suffix=css.split('/* Original 4179 KPI and status tone utilities:')[1];
    expect(suffix).toBeTruthy();
    expect(suffix).toContain('.hercules-original-surface .bg-emerald-50');
    expect(suffix).toContain('.hercules-original-surface .text-red-600');
    expect(suffix).toContain('oklch(97.9% 0.021 166.113)');
    expect(suffix).not.toContain('@property');
    expect(suffix).not.toContain(':root, :host');
  });
});

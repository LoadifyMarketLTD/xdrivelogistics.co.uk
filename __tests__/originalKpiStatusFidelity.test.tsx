import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { Truck } from 'lucide-react';
import KpiCard from '../app/components/workspace/hercules/original/components/kpi-card';
import StatusBadge from '../app/components/workspace/hercules/original/components/status-badge';
import type { Tone } from '../app/components/workspace/hercules/original/lib/status';
const status = {
  success: "bg-[#1F7A3D]/10 text-[#1F7A3D] ring-[#1F7A3D]/25",
  warning: "bg-[#F59E0B]/12 text-[#8A5A00] ring-[#F59E0B]/40",
  danger: "bg-[#C62828]/10 text-[#C62828] ring-[#C62828]/25",
  info: "bg-[#0D9488]/10 text-[#0B746B] ring-[#0D9488]/25",
  primary: "bg-[#0E3FA9]/10 text-[#0E3FA9] ring-[#0E3FA9]/25",
  neutral: "bg-[#E5E7EB] text-[#4B5563] ring-[#4B5563]/15",
  accent: "bg-[#F5A300]/14 text-[#0A234F] ring-[#F5A300]/45",
} as const;
const icons = {
  success: "bg-xd-deep-green/10 text-xd-deep-green",
  warning: "bg-xd-warning/10 text-[#8A5A00]",
  danger: "bg-xd-danger/10 text-xd-danger",
  info: "bg-xd-teal/10 text-[#0B746B]",
  primary: "bg-xd-royal/10 text-xd-royal",
  neutral: "bg-slate-100 text-slate-600",
  accent: "bg-xd-gold/10 text-[#8A5A00]",
} as const;
const dots = {
  success: "bg-[#4CAF50]",
  warning: "bg-[#F59E0B]",
  danger: "bg-[#C62828]",
  info: "bg-[#0D9488]",
  primary: "bg-[#0E3FA9]",
  neutral: "bg-[#4B5563]/60",
  accent: "bg-[#F5A300]",
} as const;
describe('exact original 4179 status and KPI visual tones',()=>{
  it('uses all seven original literal palettes, original badge geometry, and exact explicit labels',()=>{
    for(const tone of Object.keys(status) as Tone[]){
      const badge=renderToStaticMarkup(<StatusBadge tone={tone} ariaLabel={'actual '+tone}>Status {tone}</StatusBadge>);
      for(const cl of status[tone].split(' '))expect(badge).toContain(cl);
      expect(badge).toContain(dots[tone]);
      expect(badge).toContain('rounded-full px-2.5 text-[13px] leading-[18px] font-semibold');
      expect(badge).toContain('aria-label="actual '+tone+'"');
      const item=renderToStaticMarkup(<KpiCard tone={tone} label={'Metric '+tone} value="0" icon={Truck}/>);
      for(const cl of icons[tone].split(' '))expect(item).toContain(cl);
      expect(item).toContain('min-w-0 whitespace-normal break-words text-[11px] leading-tight font-medium');
      expect(item).not.toContain('truncate text-[11px] font-medium');
      expect(item).toContain('data-hercules-kpi-label');
    }
  });
  it('retains real callbacks, unavailability, exact original trend sentiment and hover, and arbitrary content',()=>{
    const html=renderToStaticMarkup(<KpiCard label="Late delivery" value={<strong>4</strong>} icon={Truck} delta={2.5} deltaGood={false} onClick={()=>{}} ariaLabel="Open late deliveries" sharedMetric/>);
    for(const s of ['text-xd-danger','2.5%','hover:shadow-xd-navy/5','aria-label="Open late deliveries"','data-workspace-kpi-card="true"','type="button"'])expect(html).toContain(s);
    expect(renderToStaticMarkup(<KpiCard label="Unknown" value={null} icon={Truck}/>)).toContain('Unavailable');
  });
  it('contains scoped exact Tailwind 4.3.3 generated utilities without another global property reset',()=>{
    const css=readFileSync('app/components/workspace/hercules/original/hercules-source-scoped.css','utf8');
    const suffix=css.split('/* Manifest-verified 4179 generated branded utilities')[1];
    expect(suffix).toBeTruthy();
    expect(suffix).toContain('.hercules-original-surface .bg-xd-deep-green');
    expect(suffix).toContain('.hercules-original-surface .text-xd-danger');
    expect(suffix).toContain('#1f7a3d');
    expect(suffix).not.toContain('@property');
    expect(suffix).not.toContain(':root, :host');
  });
});

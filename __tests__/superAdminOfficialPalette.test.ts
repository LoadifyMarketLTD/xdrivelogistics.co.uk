import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {Button} from '../app/components/workspace/hercules/original/components/ui/button';

const read=(p:string)=>readFileSync(p,'utf8');
const brand=JSON.parse(read('public/brand/xdrive-colour-system-v1.json').replace(/^\uFEFF/,''));
const css=read('public/brand/xdrive-colour-system-v1.css');
describe('Official XDrive brand tokens in Original Hercules governance',()=>{
  it('preserves the eighteen approved brand colors in the shared source, not a legacy Super Admin stylesheet',()=>{
    const expected=['#0A234F','#0B2F6B','#0E3FA9','#1D57D8','#F5A300','#D4AF37','#16A34A','#1F7A3D','#4CAF50','#C62828','#F59E0B','#0D9488','#FFFFFF','#F4F6F8','#E5E7EB','#1A1F2B','#1F2937','#4B5563'];
    expect(Object.values(brand.colors)).toEqual(expected);
    expect(Array.from(css.matchAll(/--xd-color-[a-z-]+:\s*(#[0-9A-F]{6});/g),m=>m[1])).toEqual(expected);
  });
  it('preserves the exact 32 Original 4179 scoped design tokens from the exact manifest-verified reference',()=>{
    const expected = {
      "--radius": "0.75rem",
      "--background": "#f4f6f8",
      "--foreground": "#1f2937",
      "--card": "#ffffff",
      "--card-foreground": "#1f2937",
      "--popover": "#ffffff",
      "--popover-foreground": "#1f2937",
      "--primary": "#0b2f6b",
      "--primary-foreground": "#ffffff",
      "--secondary": "#ffffff",
      "--secondary-foreground": "#0a234f",
      "--muted": "#eef1f4",
      "--muted-foreground": "#4b5563",
      "--accent": "#e8eefb",
      "--accent-foreground": "#0e3fa9",
      "--destructive": "#c62828",
      "--border": "#e5e7eb",
      "--input": "#d6dae0",
      "--ring": "#f5a300",
      "--chart-1": "#0e3fa9",
      "--chart-2": "#f5a300",
      "--chart-3": "#0d9488",
      "--chart-4": "#1f7a3d",
      "--chart-5": "#c62828",
      "--sidebar": "#0a234f",
      "--sidebar-foreground": "#c9d4e8",
      "--sidebar-primary": "#f5a300",
      "--sidebar-primary-foreground": "#0a234f",
      "--sidebar-accent": "#0e3fa9",
      "--sidebar-accent-foreground": "#ffffff",
      "--sidebar-border": "#173a75",
      "--sidebar-ring": "#f5a300"
    };
    const scoped=read('app/components/workspace/hercules/original/hercules-source-scoped.css');
    const match=scoped.match(/\.hercules-original-surface\{(--radius:[^}]+)\}/);
    expect(match).toBeTruthy();
    const actual=Object.fromEntries([...match![1].matchAll(/(--[\w-]+):\s*([^;]+)(?:;|$)/g)].map(m=>[m[1],m[2].trim()]));
    expect(Object.keys(expected)).toHaveLength(32);
    expect(actual).toEqual(expected);
    expect(brand.roles.canvas).toBe('lightCanvas');
    expect(brand.roles.mutedText).toBe('secondaryText');
    expect(read('app/super-admin/layout.tsx')).not.toContain('super-admin-visual-contract.css');
  });
  it('uses the exact authenticated-reference stadium action variants',()=>{
    const render=(variant:'default'|'secondary'|'commercial'|'positive'|'danger')=>renderToStaticMarkup(createElement(Button,{variant},'Action'));
    expect(render('default')).toContain('bg-xd-royal text-white');
    expect(render('secondary')).toContain('bg-white text-xd-navy');
    expect(render('commercial')).toContain('bg-xd-gold text-xd-navy');
    expect(render('positive')).toContain('bg-xd-deep-green text-white');
    expect(render('danger')).toContain('bg-xd-danger text-white');
    expect(render('default')).toContain('rounded-full');
    expect(render('default')).not.toContain('rounded-md');
  });
});

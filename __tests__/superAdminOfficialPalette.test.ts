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
  it('preserves the exact 32 Original 4179 scoped design tokens independently of the public brand palette',()=>{
    const expected = {
      "--radius": "0.625rem",
      "--background": "oklch(0.982 0.004 255)",
      "--foreground": "oklch(0.22 0.035 262)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.22 0.035 262)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.22 0.035 262)",
      "--primary": "oklch(0.321 0.113 260.3)",
      "--primary-foreground": "oklch(1 0 0)",
      "--secondary": "oklch(0.955 0.012 260)",
      "--secondary-foreground": "oklch(0.321 0.113 260.3)",
      "--muted": "oklch(0.962 0.006 258)",
      "--muted-foreground": "oklch(0.52 0.025 260)",
      "--accent": "oklch(0.95 0.025 260)",
      "--accent-foreground": "oklch(0.321 0.113 260.3)",
      "--destructive": "oklch(0.58 0.22 25)",
      "--border": "oklch(0.915 0.008 258)",
      "--input": "oklch(0.9 0.01 258)",
      "--ring": "oklch(0.755 0.169 65)",
      "--chart-1": "oklch(0.321 0.113 260.3)",
      "--chart-2": "oklch(0.755 0.169 65)",
      "--chart-3": "oklch(0.6 0.13 250)",
      "--chart-4": "oklch(0.68 0.11 190)",
      "--chart-5": "oklch(0.65 0.2 20)",
      "--sidebar": "oklch(0.321 0.113 260.3)",
      "--sidebar-foreground": "oklch(0.88 0.03 258)",
      "--sidebar-primary": "oklch(0.755 0.169 65)",
      "--sidebar-primary-foreground": "oklch(0.21 0.07 260)",
      "--sidebar-accent": "oklch(0.38 0.12 260)",
      "--sidebar-accent-foreground": "oklch(1 0 0)",
      "--sidebar-border": "oklch(0.4 0.1 260)",
      "--sidebar-ring": "oklch(0.755 0.169 65)"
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
  it('uses original default/secondary action variants and explicit semantic extensions, without the retired stadium skin',()=>{
    const render=(variant:'default'|'secondary'|'commercial'|'positive'|'danger')=>renderToStaticMarkup(createElement(Button,{variant},'Action'));
    expect(render('default')).toContain('bg-primary text-primary-foreground');
    expect(render('secondary')).toContain('bg-secondary text-secondary-foreground');
    expect(render('commercial')).toContain('bg-sidebar-primary text-sidebar-primary-foreground');
    expect(render('positive')).toContain('bg-emerald-700 text-white');
    expect(render('danger')).toContain('bg-destructive/10 text-destructive');
    expect(render('default')).toContain('rounded-md');
    expect(render('default')).not.toContain('rounded-full');
  });
});

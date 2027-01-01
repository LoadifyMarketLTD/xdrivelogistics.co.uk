import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PageHeader from '../app/components/workspace/hercules/original/components/page-header';
import Panel from '../app/components/workspace/hercules/original/components/panel';
import { Button } from '../app/components/workspace/hercules/original/components/ui/button';
import { Input } from '../app/components/workspace/hercules/original/components/ui/input';
import { Table, TableBody, TableHead, TableHeader, TableRow, TableCell } from '../app/components/workspace/hercules/original/components/ui/table';
import StatusBadge from '../app/components/workspace/hercules/original/components/status-badge';
import KpiCard from '../app/components/workspace/hercules/original/components/kpi-card';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const original = 'app/components/workspace/hercules/original/';
const shellPath = 'app/components/workspace/hercules/workspace-shell.tsx';

describe('Super Admin Original 4179 semantic typography', () => {
  it('uses the single protected Original workspace scope, with no retired typography authority', () => {
    const layout = read('app/super-admin/layout.tsx');
    const bridge = read('app/super-admin/_components/SuperAdminHerculesShell.tsx');
    const shell = read(shellPath);
    expect(layout).toContain('SuperAdminWorkspaceShell');
    expect(bridge).toContain('HerculesWorkspaceShell');
    expect(shell).toContain('hercules-original-surface');
    expect(shell).toContain("import './original/hercules-source-scoped.css'");
    for (const file of ['super-admin-cx-typography.css','super-admin-visual-contract.css']) {
      expect(layout).not.toContain(file);
      expect(fs.existsSync(path.join(process.cwd(), 'app/super-admin', file))).toBe(false);
    }
  });

  it('loads the exact Original 4179 local Instrument Sans and JetBrains Mono families with pinned OFL provenance', () => {
    const directory='public/brand/hercules-4179/fonts/';
    const source=JSON.parse(read(directory+'SOURCE.json'));
    expect(source.assets).toHaveLength(6);
    expect(source.reference).toContain('Hercules Original 4179');
    const expected: Record<string,string> = {
      'InstrumentSans-variable.ttf':'b24f1812584816958afcf22e22d08e44318c5e51651e25d2438efdde389b33b1',
      'InstrumentSans-OFL.txt':'9e27a72ed30eb49a08678f6a5d6ed98ec7ba5368f541637ee0683ec9134ef966',
      'InstrumentSans-METADATA.pb':'817facec338ca899ce22324c996fe88567f8ba41ae9519a8cd2731080e6a391a',
      'JetBrainsMono-variable.ttf':'48715a42ec242c21e9f02692891e147d022299a52e48d5e413e1a942193ffeda',
      'JetBrainsMono-OFL.txt':'b2fe5e8987594e9ffd1d2ca52a2f5d73eb8335243893c5d6254b5ad69269591d',
      'JetBrainsMono-METADATA.pb':'f222f6a6681f5a183c6f5b4164b4179c7b77ffe63559e8918be2e0dc131f107a',
    };
    expect(source.assets.map((asset:{file:string})=>asset.file).sort()).toEqual(Object.keys(expected).sort());
    for(const asset of source.assets){
      expect(asset.googleFontsRevision).toBe('d50d12f162efc7bde4ce60f64b03949c56c9f317');
      expect(asset.license).toBe('OFL-1.1');
      const bytes=fs.readFileSync(path.join(process.cwd(),directory,asset.file));
      expect(bytes.length).toBe(asset.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(expected[asset.file]);
      expect(asset.sha256).toBe(expected[asset.file]);
    }
    for(const family of ['InstrumentSans','JetBrainsMono']){
      const metadata=read(directory+family+'-METADATA.pb');
      expect(metadata).toContain('subsets: "latin"');
      expect(metadata).toContain('subsets: "latin-ext"');
    }
    const css=read(original+'hercules-fonts.css');
    expect(css).toContain('font-family: "Instrument Sans"');
    expect(css).toContain('font-weight: 400 700');
    expect(css).toContain('font-family: "JetBrains Mono"');
    for(const family of ['InstrumentSans','JetBrainsMono']) expect(css).toContain('/brand/hercules-4179/fonts/'+family+'-variable.ttf');
    expect(css).not.toMatch(/(?:@import|url\()\s*['"]?https?:/);
    const scoped=read(original+'hercules-source-scoped.css');
    expect(scoped).toContain('--default-font-family:"Instrument Sans"');
    expect(scoped).toContain('--default-mono-font-family:"JetBrains Mono"');
    const shell=read(shellPath);
    expect(shell.indexOf("import './original/hercules-fonts.css'")).toBeGreaterThanOrEqual(0);
    expect(shell.indexOf("import './original/hercules-source-scoped.css'")).toBeGreaterThan(shell.indexOf("import './original/hercules-fonts.css'"));
  });

  it('renders distinct semantic page, section, form, table and status typography', () => {
    const table = createElement(Table, null,
      createElement(TableHeader,null,createElement(TableRow,null,createElement(TableHead,null,'Reference'))),
      createElement(TableBody,null,createElement(TableRow,null,createElement(TableCell,null,'XDL-123'))));
    const html = renderToStaticMarkup(createElement('div',{className:'hercules-original-surface'},
      createElement(PageHeader,{title:'Platform overview',description:'Verified operations',actions:createElement(Button,{size:'sm'},'Refresh')}),
      createElement(Panel,{title:'Records',description:'Operational evidence',children:createElement('div',null,createElement(Input,{'aria-label':'Search'}),table,createElement(StatusBadge,{tone:'success',children:'Active'}))})));
    expect(html).toMatch(/<h1 class="[^"]*text-xl[^"]*font-semibold[^"]*md:text-2xl[^"]*">Platform overview<\/h1>/);
    expect(html).toMatch(/<h2 class="[^"]*text-sm[^"]*font-semibold[^"]*">Records<\/h2>/);
    expect(html).toContain('data-slot="button"');
    expect(html).toMatch(/<button[^>]+class="[^"]*text-sm[^>]+data-size="sm"|<button[^>]+data-size="sm"[^>]+class="[^"]*text-sm/);
    expect(html).toContain('data-slot="input"');
    expect(html).toContain('md:text-sm');
    expect(html).toMatch(/<table[^>]+data-slot="table"[^>]+class="[^"]*text-sm/);
    expect(html).toContain('data-slot="table-head"');
    expect(html).toContain('data-slot="table-cell"');
    expect(html).toContain('XDL-123');
    expect(html).toContain('Active');
    const metric = renderToStaticMarkup(createElement(KpiCard,{label:'Completed',value:'42'}));
    expect(metric).toMatch(/<span class="[^"]*truncate[^"]*text-2xl[^"]*font-semibold[^"]*tracking-tight[^"]*">42<\/span>/);
    const wrapped = renderToStaticMarkup(createElement(KpiCard,{label:'Reference',value:'Long record',valueWrap:true}));
    expect(wrapped).toMatch(/<span class="[^"]*break-words[^"]*text-2xl[^"]*font-semibold[^"]*tracking-tight[^"]*">Long record<\/span>/);
    expect(read(original+'components/ui/sidebar.tsx')).toContain('data-active:font-medium');
  });

  it('preserves keyboard focus, coarse-pointer target sizing and reduced motion in Original scope', () => {
    const a11y = read('app/components/workspace/hercules/original-workspace-accessibility.css');
    expect(a11y).toContain('@media (pointer: coarse)');
    expect(a11y).toContain('min-block-size: 44px');
    expect(a11y).toContain('min-inline-size: 44px');
    expect(a11y).toContain('@media (prefers-reduced-motion: reduce)');
    expect(read(original+'components/ui/button.tsx')).toContain('focus-visible:ring-3');
    expect(read(original+'components/ui/input.tsx')).toContain('focus-visible:ring-3');
    expect(read(original+'components/ui/sidebar.tsx')).toContain('focus-visible:ring-2');
  });
});

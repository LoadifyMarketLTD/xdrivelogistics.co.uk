import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  SuperAdminPageHeader, SuperAdminMetricGrid, SuperAdminMetricCard, SuperAdminSectionCard,
} from '../app/super-admin/_components/SuperAdminEnterprisePrimitives';

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
function runtimeFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const relative = path.join(dir, entry.name);
    return entry.isDirectory() ? runtimeFiles(relative) : /\.(?:ts|tsx|css)$/.test(entry.name) ? [relative] : [];
  });
}
const retired = [
  'super-admin-light.css', 'super-admin-light-hardening.css', 'super-admin-master-contract.css',
  'super-admin-v2-icon-enforcement.css', 'super-admin-visual-contract.css', 'super-admin-cx-typography.css',
];
const layout = read('app/super-admin/layout.tsx');
const workspace = read('app/super-admin/_components/SuperAdminWorkspaceShell.tsx');
const bridge = read('app/super-admin/_components/SuperAdminHerculesShell.tsx');
const sharedShell = read('app/components/workspace/hercules/workspace-shell.tsx');
const primitive = read('app/super-admin/_components/SuperAdminEnterprisePrimitives.tsx');
const command = read('app/super-admin/page.tsx');
const marketplace = read('app/super-admin/marketplace/page.tsx');

describe('Super Admin Original Hercules visual authority', () => {
  it('uses the protected platform-owner bridge and the actual Original shell', () => {
    expect(layout).toContain('<SuperAdminWorkspaceShell>');
    expect(layout).toContain("export const dynamic = 'force-dynamic'");
    expect(layout).toContain('index: false, follow: false');
    expect(workspace).toContain('<SuperAdminHerculesShell');
    expect(workspace).toContain("role: 'platform_owner'");
    expect(bridge).toContain("user?.workspaceRole === 'platform_owner'");
    expect(bridge).toContain('const groups = authorized ? definition.nav : []');
    expect(bridge).toContain('<HerculesWorkspaceShell');
    for (const part of ['SidebarProvider','AppSidebar','SidebarInset','TopBar','MobileNav','original/hercules-source-scoped.css']) expect(sharedShell).toContain(part);
    for (const legacy of retired) expect(layout).not.toContain(legacy);
  });

  it('does not return retired visual layers or their active imports', () => {
    for (const legacy of retired) {
      expect(fs.existsSync(path.join(root, 'app/super-admin', legacy)), legacy).toBe(false);
      expect(runtimeFiles('app/super-admin').filter(file => read(file).includes(legacy)), legacy).toEqual([]);
    }
  });

  it('prevents obsolete palette, typography and root selectors entering governance runtime', () => {
    const runtime = runtimeFiles('app/super-admin').map(read).join('\n');
    for (const marker of ['#1A73E8','Roboto','#0f172a','#1e293b','super-admin-light-root','super-admin-enterprise-root']) {
      expect(runtime, marker).not.toContain(marker);
    }
  });

  it('renders the original page and panel hierarchy without replacing operational content', () => {
    for (const module of ['page-header','panel','page-container','ui/table','ui/button']) expect(primitive).toContain('original/components/'+module);
    const html = renderToStaticMarkup(createElement('div', null,
      createElement(SuperAdminPageHeader, {eyebrow:'Governance',title:'Platform Control',description:'Review records'}),
      createElement(SuperAdminSectionCard, {title:'Verified data',children:createElement('span',null,'Retained evidence')})
    ));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('Platform Control');
    expect(html).toContain('<h2');
    expect(html).toContain('Verified data');
    expect(html).toContain('Retained evidence');
    expect(html).not.toContain('super-admin-enterprise-root');
  });

  it('retains the real Command Centre KPI data surface, without the obsolete connected panel', () => {
    expect(command).not.toContain('ConnectedExchangePanel');
    expect(command).toContain('data-contract-surface="command-centre-kpis"');
  });

  it('uses the responsive Original KPI and preserves unknown rather than invented zero', () => {
    const html = renderToStaticMarkup(createElement(SuperAdminMetricGrid, {children:[
      createElement(SuperAdminMetricCard,{key:'known',label:'Companies',value:3}),
      createElement(SuperAdminMetricCard,{key:'missing',label:'Unverified records',value:null}),
    ]}));
    expect(html).toContain('data-card="enterprise-metric"');
    expect(html).toContain('Companies');
    expect(html).toContain('>3<');
    expect(html).toContain('Unavailable');
    expect(html).not.toContain('>0<');
    expect(marketplace).not.toContain('#0f172a');
    expect(marketplace).not.toContain('#1e293b');
    expect(marketplace).toContain('SuperAdminPageHeader');
    expect(marketplace).toContain('SuperAdminMetricGrid');
  });
});

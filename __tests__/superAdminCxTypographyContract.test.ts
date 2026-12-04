import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('XD-TYPO-003 enterprise typography', () => {
  const layout = read('app/super-admin/layout.tsx');
  const typography = read('app/super-admin/super-admin-cx-typography.css');
  const primitives = read('app/super-admin/_components/SuperAdminEnterprisePrimitives.module.css');
  const shell = read('app/super-admin/_components/SuperAdminCardNavigationShell.module.css');

  it('preserves the typography authority after the enterprise visual contract', () => {
    const visualIndex = layout.indexOf("import './super-admin-visual-contract.css'");
    const typeIndex = layout.indexOf("import './super-admin-cx-typography.css'");
    expect(visualIndex).toBeGreaterThanOrEqual(0);
    expect(typeIndex).toBeGreaterThan(visualIndex);
  });

  it('loads the four approved weights of Inter locally including extended Latin', () => {
    expect(typography).toContain('--sa-font-family: Inter, sans-serif;');
    for (const weight of [400,500,600,700]) {
      for (const subset of ['latin','latin-ext']) {
        expect(typography).toContain('@fontsource/inter/'+subset+'-'+weight+'.css');
        expect(fs.existsSync(path.join(process.cwd(),'node_modules/@fontsource/inter',subset+'-'+weight+'.css'))).toBe(true);
      }
    }
    expect(typography).not.toContain('HK Nova');
    expect(typography).not.toMatch(/@import\s+['"]https?:/);
    expect(typography).not.toContain('font-family: inherit !important');
  });

  it('preserves the complete semantic hierarchy and the 14px operational floor', () => {
    const expected = {
      'display-kpi':'700 32px/40px','financial-value':'700 28px/36px',
      'page-title':'700 24px/32px','section-title':'600 20px/28px',
      'card-title':'600 16px/24px','entity-title':'600 18px/24px',
      'body-primary':'400 14px/20px','operational-value':'500 14px/20px',
      'sidebar-navigation':'500 14px/20px','active-navigation':'600 14px/20px',
      'breadcrumb':'500 13px/18px','table-header':'600 13px/18px',
      'table-value-emphasis':'600 14px/20px','form-label':'500 14px/20px',
      'status-badge':'600 12px/16px','metadata':'400 12px/16px'
    };
    for (const [key,value] of Object.entries(expected)) expect(typography).toContain('--sa-type-'+key+': '+value+' var(--sa-font-family);');
    expect(typography).toContain('--sa-type-form-input: var(--sa-type-body-primary);');
    expect(typography).toContain('--sa-type-table-body: var(--sa-type-body-primary);');
    expect(typography).toContain('--sa-type-tab: var(--sa-type-primary-button);');
  });

  it('binds shared components to their semantic tokens rather than flattening all text', () => {
    for (const role of ['display-kpi','page-title','section-title','table-header','table-body','status-badge']) expect(primitives).toContain('font: var(--sa-type-'+role+');');
    expect(primitives).toContain('font-variant-numeric: tabular-nums;');
    expect(shell).toContain('font: var(--sa-type-sidebar-navigation);');
    expect(shell).toContain('font: var(--sa-type-active-navigation);');
    expect(typography).not.toContain('font-size: 14px !important;');
  });

  it('retains keyboard focus, interaction target sizing and reflow safeguards', () => {
    expect(typography).toContain(':focus-visible');
    expect(typography).toContain('min-height: 44px !important;');
    expect(typography).toContain('@media (pointer: coarse)');
    expect(typography).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
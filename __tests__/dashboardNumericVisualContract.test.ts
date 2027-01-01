import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardHomeHeader } from '../app/components/workspace/DashboardHomePrimitives';

describe('dashboard numeric visual contract', () => {
  it('keeps dashboard titles at 20px or larger and 600 weight on the Hercules header', () => {
    const primitive = readFileSync(join(process.cwd(), 'app/components/workspace/DashboardHomePrimitives.tsx'), 'utf8');
    expect(primitive).toContain("import PageHeader from './hercules/original/components/page-header'");
    const html=renderToStaticMarkup(createElement(DashboardHomeHeader,{eyebrow:'Workspace',title:'Actual dashboard',description:'Actual description'}));
    expect(html).toMatch(/<h1 class="text-xl font-semibold[^"]*">Actual dashboard<\/h1>/);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('Actual description');
  });
});

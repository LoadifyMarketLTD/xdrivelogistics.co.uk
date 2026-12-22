import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('dashboard numeric visual contract', () => {
  it('keeps dashboard titles at 20px or larger and 600 weight on the Hercules header', () => {
    const primitive = readFileSync(join(process.cwd(), 'app/components/workspace/DashboardHomePrimitives.tsx'), 'utf8');
    const header = readFileSync(join(process.cwd(), 'app/components/workspace/hercules/page-header.tsx'), 'utf8');
    expect(primitive).toContain("import PageHeader from './hercules/page-header'");
    expect(primitive).toContain('<PageHeader eyebrow={eyebrow} title={title}');
    // Tailwind text-xl is 20px and font-semibold is 600.
    expect(header).toMatch(/<h1 className="text-xl font-semibold[^"]*">\{title\}<\/h1>/);
  });
});

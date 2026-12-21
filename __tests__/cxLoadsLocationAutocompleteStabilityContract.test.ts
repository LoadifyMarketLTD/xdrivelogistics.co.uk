import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync(
  path.join(process.cwd(), 'app/components/workspace/useCompanyMarketplaceController.ts'),
  'utf8',
);

describe('CX Loads location autocomplete stability', () => {
  it('does not auto-run the marketplace search while FROM or TO text is being typed', () => {
    const start = source.indexOf('const autoLoadsFilterKey = useMemo');
    const end = source.indexOf('}), [filters, quick]);', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const autoRefreshBlock = source.slice(start, end);
    expect(autoRefreshBlock).toContain('fromRadius: filters.fromRadius');
    expect(autoRefreshBlock).toContain('toRadius: filters.toRadius');
    expect(autoRefreshBlock).not.toContain('from: filters.from');
    expect(autoRefreshBlock).not.toContain('to: filters.to');
    expect(source).toContain('loadLoadsRef.current(1,false)');
    expect(source).toContain('clearTimeout(timer)');
  });

  it('keeps explicit Search as the action that applies FROM and TO', () => {
    const fields = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/MarketplaceSearchFields.tsx'), 'utf8');
    expect(fields).toContain('onClick={() => void loadLoads(1, true)}');
    expect(fields).toContain("onChange={(e) => setFilter('from', e.target.value)}");
    expect(fields).toContain("onChange={(e) => setFilter('to', e.target.value)}");
  });
});

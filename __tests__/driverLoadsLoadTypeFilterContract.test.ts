import fs from 'node:fs';
import path from 'node:path';
import { marketplaceLoadType } from '../app/driver/_components/marketplaceLoadType';

const source = fs.readFileSync(path.join(process.cwd(), 'app/driver/loads/page.tsx'), 'utf8');

describe('Driver Loads load type tabs', () => {
  it('makes the visible load-type tabs functional instead of decorative', () => {
    expect(source).toContain("type LoadTypeFilter = 'all' | 'on_demand' | 'regular_load' | 'daily_hire'");
    expect(source).toContain("onClick={() => selectLoadWindowTab(tab.id)}");
    expect(source).toContain("setLoadTypeFilter(next === 'on_demand' ? 'on_demand' : 'all')");
    expect(source).toContain("(['regular_load','daily_hire'] as const).map(category");
    expect(source).toContain("setLoadTypeFilter(category)");
    expect(source).toContain("return marketplaceLoadType(load)");
    expect(source).toContain("loadTypeFilter !== 'all' && loadType(load) !== loadTypeFilter");
  });

  it.each([
    [{load_type:'regular_load',service_mode:'same_day'},'regular_load'],
    [{load_type:'daily_hire',service_mode:'direct'},'daily_hire'],
    [{load_type:'on_demand',service_mode:'daily hire'},'on_demand'],
    [{loadType:'regular_load'},'regular_load'],
    [{service_mode:'daily hire'},'daily_hire'],
    [{service_mode:'same_day'},'on_demand'],
  ] as const)('filters canonical and legacy categories %j', (load, expected) => {
    expect(marketplaceLoadType(load)).toBe(expected);
  });
  it('persists and clears the load-type filter with saved search defaults', () => {
    expect(source).toContain('loadTypeFilter: LoadTypeFilter');
    expect(source).toContain("setLoadTypeFilter(saved.loadTypeFilter ?? 'all')");
    expect(source).toContain('loadTypeFilter, sortBy');
    expect(source).toContain("setLoadTypeFilter('all')");
  });
});

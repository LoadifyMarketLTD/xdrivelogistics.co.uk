import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OperationalExpandAllControl } from '../app/components/workspace/OperationalExpandAllControl';
import OriginalDataTable from '../app/components/workspace/hercules/original/components/data-table';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Original Hercules global Expand all / Collapse all operational contract', () => {
  const shared = read('app/components/workspace/OperationalExpandAllControl.tsx');
  const driverJobs = read('app/driver/jobs/page.tsx');
  const driverLoads = read('app/driver/loads/page.tsx');
  const driverAdvancedLoads = read('app/driver/loads/search/page.tsx');
  const driverQuotes = read('app/driver/quotes/page.tsx') + read('app/components/workspace/hercules/quote-register.tsx');
  const driverDiary = read('app/driver/history/page.tsx');
  const driverReturns = read('app/driver/returns/page.tsx');
  const adminDiary = read('app/components/workspace/OperationsDiaryPage.tsx');
  const companyMarketplace = read('app/components/workspace/CompanyAdminMarketplace.tsx') + read('app/components/workspace/useCompanyMarketplaceController.ts');
  const adminJobs = read('app/components/workspace/hercules/company-jobs.tsx');
  const originalJobs = read('app/components/workspace/hercules/original/routes/_app/jobs.tsx');

  it('renders the actual original button, preserves action, accessible state and disabled semantics', () => {
    const onToggle = vi.fn();
    const markup = (expanded: boolean, disabled = false) => renderToStaticMarkup(createElement(OperationalExpandAllControl, { expanded, disabled, onToggle, noun: 'jobs' }));
    const collapsed = markup(false);
    expect(collapsed).toContain('data-slot="button"');
    expect(collapsed).toContain('type="button"');
    expect(collapsed).toContain('aria-label="Expand all visible jobs"');
    expect(collapsed).toContain('aria-pressed="false"');
    expect(markup(true)).toContain('aria-label="Collapse all visible jobs"');
    expect(markup(true)).toContain('aria-pressed="true"');
    expect(markup(false, true)).toContain('disabled=""');
    expect(shared).toContain('onClick={onToggle}');
    expect(shared).not.toContain('OperationalExpandAllControl.module.css');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('keeps Driver Jobs globally expandable for the visible filtered records', () => {
    expect(driverJobs).toContain('original/components/ui/button');
    expect(driverJobs).toContain('onClick={toggleExpandAll}');
    expect(driverJobs).toContain('disabled={!filteredJobs.length}');
    expect(driverJobs).toContain('renderExpandedRow=');
    expect(driverJobs).toContain('allVisibleExpanded');
    expect(driverJobs).toContain('for (const job of filteredJobs)');
  });

  it('keeps Driver Loads, Advanced Search, Quotes and Diary globally expandable', () => {
    expect(driverLoads).toContain('OperationalExpandAllControl');
    expect(driverAdvancedLoads).toContain('OperationalExpandAllControl');
    expect(driverAdvancedLoads).toContain('allExpanded');
    expect(driverAdvancedLoads).toContain('new Set(loads.map');
    expect(driverQuotes).toContain('<HerculesQuoteRegister');
    expect(driverQuotes).toMatch(/Expand [Aa]ll/);
    expect(driverQuotes).toMatch(/Collapse [Aa]ll/);
    expect(driverQuotes).not.toContain('cx-expand-entries-control');
    expect(driverQuotes).toContain('allVisibleExpanded(visible)');
    expect(driverQuotes).toContain('toggleExpandAll(visible)');
    expect(driverQuotes).toContain('for(const item of visible)');
    expect(driverQuotes).toContain('renderExpandedRow=');
    expect(driverQuotes).toContain('e.stopPropagation();toggle(r.id)');
    expect(driverDiary).toContain('onClick={toggleExpandAll}');
    expect(driverDiary).toContain('disabled={!visibleJobs.length');
    expect(driverDiary).toContain('Collapse All Entries');
    expect(driverDiary).not.toContain('cx-expand-entries-control');
    expect(driverDiary).toContain('allExpanded');
    expect(driverDiary).toContain('toggleExpandAll');
  });

  it('passes only the actual sorted/paginated rows to the Original expansion control, including an empty disabled state', () => {
    type Row = {id: string; score: number};
    const columns = [{key:'score',header:'Quote',cell:(r:Row)=>r.id,sortValue:(r:Row)=>r.score}];
    const onToggle=vi.fn();
    const visibleIds: string[][]=[];
    const renderVisibleActions=(visible:readonly Row[])=>{
      visibleIds.push(visible.map(r=>r.id));
      return createElement(OperationalExpandAllControl,{expanded:false,disabled:!visible.length,onToggle,noun:'quotes'});
    };
    const page=renderToStaticMarkup(createElement(OriginalDataTable<Row>,{
      rows:[{id:'third',score:3},{id:'first',score:1},{id:'second',score:2}],columns,rowKey:r=>r.id,
      initialSort:{key:'score',dir:'asc'},pageSize:1,pageIndex:1,renderVisibleActions,
      renderExpandedRow:r=>createElement('span',null,'Expanded '+r.id),
    }));
    expect(visibleIds).toEqual([['second']]);
    expect(page).toContain('Expanded second');expect(page).not.toContain('Expanded first');expect(page).not.toContain('Expanded third');
    const empty=renderToStaticMarkup(createElement(OriginalDataTable<Row>,{rows:[],columns,rowKey:r=>r.id,renderVisibleActions}));
    expect(visibleIds).toEqual([['second'],[]]);
    expect(empty).toMatch(/<button[^>]*disabled=""[^>]*>/);expect(empty).toContain('aria-label="Expand all visible quotes"');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('keeps Driver Return Journeys globally expandable even when no row is initially open', () => {
    expect(driverReturns).toContain('OperationalExpandAllControl');
    expect(driverReturns).toContain('allVisibleExpanded');
    expect(driverReturns).toContain('Object.fromEntries(journeys.map');
    expect(driverReturns).not.toContain("journeys.some((journey) => expanded[journey.id] === true) && <button");
  });

  it('keeps Admin Diary globally expandable', () => {
    expect(adminDiary).toContain('allVisibleExpanded');
    expect(adminDiary).toContain('toggleExpandAll');
    expect(adminDiary).toContain('original/components/ui/button');
    expect(adminDiary).toContain('disabled={!visible.length');
    expect(adminDiary).toContain('for (const job of visible)');
    expect(adminDiary).not.toContain('cx-expand-entries-control');
    expect(adminDiary).toContain('onClick={toggleExpandAll}');
  });

  it('keeps Company Marketplace load results globally expandable', () => {
    expect(companyMarketplace).toContain('Expand All Entries');
    expect(companyMarketplace).toContain('allVisibleExpanded');
    expect(companyMarketplace).toContain('toggleExpandAll');
    expect(companyMarketplace).toContain('const loadsForExpansion = visibleLoads');
    expect(companyMarketplace).toContain('for (const load of loadsForExpansion)');
    expect(companyMarketplace).toContain('next.delete(load.id)');
    expect(companyMarketplace).toContain('next.add(load.id)');
  });

  it('keeps Admin Jobs expandable through the one original register on every viewport', () => {
    expect(adminJobs).toContain('setExpanded(v=>!v)');
    expect(adminJobs).toContain('!p.allFilteredJobs.length');
    expect(originalJobs).toContain('renderExpandedRow={p.expanded?p.details:undefined}');
    expect(originalJobs).toContain('pageSize={p.perPage}');
    expect(originalJobs).toContain('rows={rows}');
    expect(read('app/admin/jobs/page.tsx')).toContain('<HerculesCompanyJobs');
    expect(fs.existsSync(path.join(process.cwd(),'app/components/workspace/JobsOperationalTable.tsx'))).toBe(false);
  });
});

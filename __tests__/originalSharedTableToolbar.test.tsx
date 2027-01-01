import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import TableToolbar from '../app/components/workspace/hercules/table-toolbar';
import OriginalTableToolbar from '../app/components/workspace/hercules/original/components/table-toolbar';

describe('original Hercules shared table toolbar', () => {
  const filters=[{value:'all',label:'All records',count:null},{value:'open',label:'Open',count:0},{value:'done',label:'Done',count:7}];
  const onSearch=()=>{},onChange=()=>{};
  it('delegates to the exact original component, preserving search, selected filter, null/zero counts and action order',()=>{
    expect(TableToolbar).toBe(OriginalTableToolbar);
    const html=renderToStaticMarkup(<TableToolbar search="Reference" onSearch={onSearch} placeholder="Search records..." filters={filters} value="open" onChange={onChange}><button type="button">Export visible</button></TableToolbar>);
    expect(html).toContain('role="group" aria-label="Filter records"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Open<span[^>]*>0<\/span>/);
    expect(html).toMatch(/All records<\/button>/);
    expect(html).toMatch(/Done<span[^>]*>7<\/span>/);
    expect(html).toContain('value="Reference"');
    expect(html).toContain('aria-label="Search records"');
    expect(html).toContain('data-slot="input"');
    expect(html).toContain('type="search"');
    expect(html.indexOf('Export visible')).toBeLessThan(html.indexOf('type="search"'));
    expect(html).not.toMatch(/hercules-table-toolbar|hercules-table-filter-chips|hercules-table-search/);
  });
  it('renders noninteractive supplied filter state and search when no filter callback exists',()=>{
    const html=renderToStaticMarkup(<TableToolbar search="" onSearch={onSearch} filters={filters} value="open" stacked />);
    expect(html.match(/disabled=""/g)).toHaveLength(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Search"');
    expect(html).not.toContain('lg:flex-row');
  });
});

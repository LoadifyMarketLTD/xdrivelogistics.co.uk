import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { ActionButton, AlertBanner, DataTable, EmptyState, ErrorState, LoadingState, OperationalCard, OperationalTable, Panel, PermissionDeniedState, SemanticStatusBadge, StatusBadge, WorkspaceRouteTabs } from '../app/components/workspace/WorkspaceUI';
import { OriginalWorkspaceSurface } from '../app/components/workspace/hercules/original-workspace-surface';
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/settings/security/change' }));
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a> }));
const render=(children:ReactNode)=>renderToStaticMarkup(<OriginalWorkspaceSurface>{children}</OriginalWorkspaceSurface>);
describe('original shared operational primitives',()=>{
  it('preserves route navigation and longest-parent selection rather than creating inactive tab panels',()=>{
    const html=render(<WorkspaceRouteTabs ariaLabel="Settings" items={[{href:'/admin/settings',label:'Overview'},{href:'/admin/settings/security',label:'Security'}]} note="Actual settings"/>);
    expect(html).toMatch(new RegExp('href="/admin/settings/security"[^>]*aria-selected="true"[^>]*aria-current="page"'));
    expect(html).toMatch(new RegExp('href="/admin/settings"[^>]*aria-selected="false"'));
    expect(html).toContain('Actual settings');
    expect(html).not.toContain('workspace-tab-strip');
  });
  it('preserves panel descriptions and actions without a title, semantic card tag/footer and body content',()=>{
    const html=render(<><Panel description="Details" actions={<ActionButton>Refresh</ActionButton>} flush>Panel records</Panel><OperationalCard as="article" subtitle="Actual subtitle" footer="Footer total">Card records</OperationalCard></>);
    for(const text of ['Details','Refresh','Panel records','Actual subtitle','Footer total','Card records','rounded-xl','data-slot="button"','<article','<footer'])expect(html).toContain(text);
    expect(html).not.toContain('xdrive-operational-card');
  });
  it('renders explicit status labels and action/empty/loading/error/permission content with original components',()=>{
    const html=render(<><StatusBadge value="pending_review" tone="orange" ariaLabel="Review pending"/><SemanticStatusBadge label="Exact status text" tone="danger"/><EmptyState title="No records" description="Try a filter" action={<ActionButton>Clear</ActionButton>} compact/><LoadingState label="Loading jobs" rows={4}/><ErrorState message="Read failed" onRetry={()=>{}}/><PermissionDeniedState reason="Company scope denied"/><AlertBanner tone="success">Saved</AlertBanner></>);
    for(const text of ['Pending Review','Review pending','Exact status text','No records','Try a filter','Clear','Loading jobs','Read failed','Retry','Company scope denied','Saved','data-slot="empty"','data-slot="alert"','data-alert-tone="success"'])expect(html).toContain(text);
    expect((html.match(/data-slot="skeleton"/g)??[]).length).toBe(4);
    expect(html).not.toContain('owner-ref-hook-empty-state');
  });
  it('uses the original horizontally-scrollable table without hiding or paginating any supplied rows',()=>{
    const rows=Array.from({length:15},(_,i)=>({id:'job-'+i,label:'Record '+String(i).padStart(2,'0'),amount:i}));
    const html=render(<OperationalTable rows={rows} columns={[{id:'name',header:'Label',cell:r=>r.label},{id:'amount',header:'Amount',cell:r=>r.amount,align:'right',sortable:true,sortValue:r=>r.amount}]} getRowKey={r=>r.id} caption="Booking register" resultsCount={15} searchSlot={<input aria-label="Search register"/>} sort={{columnId:'amount',direction:'desc'}} onSortChange={()=>{}}/>);
    expect(html).toContain('data-slot="table-container"');
    expect(html).toContain('data-slot="table"');
    expect(html).toContain('Booking register');expect(html).toContain('15 results');expect(html).toContain('aria-sort="descending"');
    expect(html.indexOf('Record 14')).toBeLessThan(html.indexOf('Record 00'));
    for(const r of rows)expect(html).toContain(r.label);
    expect(html).not.toContain('Next page');
    expect(render(<DataTable columns={['Action']} rows={[[<ActionButton key="a">Open job</ActionButton>]]}/>)).toContain('Open job');
    expect(render(<DataTable columns={['Action']} rows={[]} empty={<p>Empty register supplied</p>}/>)).toContain('Empty register supplied');
  });
});

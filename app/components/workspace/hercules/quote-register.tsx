'use client';
// Original Hercules routes/_app/quotes.tsx composition, wired to the actual
// received/submitted quote lifecycle of each XDrive role.
import { Award, ClipboardList, Clock, XCircle, XIcon } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { useState, type ReactNode } from 'react';
import DataTable, {type Column} from './original/components/data-table';
import { Button as OriginalButton } from './original/components/ui/button';
import KpiCard from './original/components/kpi-card';
import PageContainer from './original/components/page-container';
import PageHeader from './original/components/page-header';
import Panel from './original/components/panel';
import RouteCell from './route-cell';
import StatusBadge, {type Tone} from './original/components/status-badge';
import TableToolbar, {type FilterOption} from './table-toolbar';
import { Button } from './original/components/ui/button';

export type QuoteRegisterRow = {
  id:string; reference:string; origin:string; destination:string;
  originRegion?:string; destinationRegion?:string; member:string;
  submitted:string; submittedSort:string; amount:string; amountSort:number;
  stage:string; status:string; budgetDelta?:string;
  detail:()=>ReactNode;
};
const tone=(stage:string):Tone=>stage==='accepted'?'success':['unsuccessful','withdrawn','expired'].includes(stage)?'danger':stage==='shortlisted'?'info':stage==='submitted'||stage==='viewed'?'warning':'neutral';
export function QuoteInfo({label,children}:{label:string;children:ReactNode}) {
  return <div className="min-w-0 rounded-lg border p-3"><p className="text-sm text-muted-foreground">{label}</p><div className="break-words pt-1 text-sm font-medium">{children}</div></div>;
}
export function QuoteDetailGrid({children}:{children:ReactNode}) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}
export default function HerculesQuoteRegister<F extends string>({
  role,rows,stages,available,loading,search,onSearch,filters,value,onChange,selected,onSelect,onClose,actions,alerts,advanced,overlays,pageSize=12
}:{
  role:'broker'|'customer'|'driver';rows:QuoteRegisterRow[];stages:string[];available:boolean;loading:boolean;
  search:string;onSearch:(v:string)=>void;filters:FilterOption<F>[];value:F;onChange:(v:F)=>void;
  selected:string|null;onSelect:(id:string)=>void;onClose:()=>void;
  actions?:ReactNode;alerts?:ReactNode;advanced?:ReactNode;overlays?:ReactNode;pageSize?:number
}) {
  const live=stages.filter(s=>['submitted','viewed','shortlisted'].includes(s)).length;
  const won=stages.filter(s=>s==='accepted').length;
  const unsuccessful=stages.filter(s=>s==='unsuccessful').length;
  const decided=won+unsuccessful;
  const row=rows.find(r=>r.id===selected)||null;
  const poster=role!=='driver';
  const [expandedIds,setExpandedIds]=useState<Set<string>>(()=>new Set());
  const toggle=(id:string)=>setExpandedIds(current=>{const next=new Set(current);if(next.has(id)){next.delete(id)}else{next.add(id)};return next});
  const allVisibleExpanded=(visible:readonly QuoteRegisterRow[])=>visible.length>0&&visible.every(item=>expandedIds.has(item.id));
  const toggleExpandAll=(visible:readonly QuoteRegisterRow[])=>setExpandedIds(current=>{const next=new Set(current),collapse=visible.length>0&&visible.every(item=>next.has(item.id));for(const item of visible){if(collapse){next.delete(item.id)}else{next.add(item.id)}}return next;});
  const columns:Column<QuoteRegisterRow>[]=[
    {key:'load',header:'Load',cell:r=><span className="font-mono text-sm font-medium">{r.reference}</span>,sortValue:r=>r.reference},
    {key:'route',header:'Route',cell:r=><RouteCell origin={{city:r.origin,region:r.originRegion||''}} destination={{city:r.destination,region:r.destinationRegion||''}}/>},
    {key:'member',header:poster?'Carrier':'Posted by / member',cell:r=>r.member,sortValue:r=>r.member,className:'max-lg:hidden'},
    {key:'submitted',header:'Submitted',cell:r=>r.submitted,sortValue:r=>r.submittedSort,className:'max-md:hidden'},
    {key:'amount',header:poster?'Quote':'My quote',align:'right',cell:r=><span className="font-semibold">{r.amount}</span>,sortValue:r=>r.amountSort},
    {key:'vs',header:'vs budget',align:'right',className:'max-xl:hidden',cell:r=>r.budgetDelta||'Not recorded'},
    {key:'status',header:'Status',cell:r=><StatusBadge tone={tone(r.stage)}>{r.status}</StatusBadge>},
    ...(!poster?[{key:'details',header:'Details',cell:(r:QuoteRegisterRow)=><OriginalButton variant="secondary" size="sm" aria-expanded={expandedIds.has(r.id)} onClick={e=>{e.stopPropagation();toggle(r.id)}}>{expandedIds.has(r.id)?'Hide Details':'View Details'}</OriginalButton>}]:[])
  ];
  return <PageContainer className="hercules-quotes">
    <PageHeader registerHeader eyebrow="Freight exchange" title="Quotes" description={poster?'Review carrier responses and booking offers. Compare quotes and manage award decisions.':'Every quote you have submitted, the work you have won, and quotes that were unsuccessful or withdrawn.'} actions={actions}/>
    {alerts}
    {!loading&&!available&&<p role="status" className="rounded-lg border p-3 text-sm text-muted-foreground">Quote records are unavailable or incomplete. Counts may be unavailable.</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard valueWrap label={poster?'Live received quotes':'Live quotes'} value={available?live:null} iconContent={<Clock size={16}/>} tone="warning"/>
      <KpiCard valueWrap label={poster?'Accepted quotes':'Won work'} value={available?won:null} iconContent={<Award size={16}/>} tone="success"/>
      <KpiCard valueWrap label={poster?'Acceptance rate':'Win rate'} value={available&&decided?Math.round(won/decided*100)+'%':null} hint={available?(decided?decided+' decided':'No decisions yet'):undefined} iconContent={<ClipboardList size={16}/>}/>
      <KpiCard valueWrap label="Unsuccessful" value={available?unsuccessful:null} iconContent={<XCircle size={16}/>} tone="neutral"/>
    </div>
    <Panel>
      <TableToolbar search={search} onSearch={onSearch} placeholder="Load, city, member..." filters={filters} value={value} onChange={v=>{onClose();onChange(v);}}/>
      {advanced}
      {loading?<p role="status" className="p-6 text-sm text-muted-foreground">Loading quotes...</p>:(poster?<DataTable resetPageOnSort={false} rows={rows} columns={columns} rowKey={r=>r.id} onRowClick={r=>onSelect(r.id)} pageSize={pageSize} initialSort={{key:'submitted',dir:'desc'}} emptyTitle={available?'No quotes in this view':'Quote data unavailable'} emptyDescription={available?'Try another search or filter.':'Refresh to retry the connection.'}/>:<DataTable rows={rows} columns={columns} rowKey={r=>r.id} onRowClick={r=>onSelect(r.id)} pageSize={pageSize} initialSort={{key:'submitted',dir:'desc'}} emptyTitle={available?'No quotes in this view':'Quote data unavailable'} emptyDescription={available?'Try another search or filter.':'Refresh to retry the connection.'} renderVisibleActions={visible=><div className="flex justify-end border-b px-4 py-3"><OriginalButton size="sm" variant="secondary" aria-expanded={allVisibleExpanded(visible)} disabled={!visible.length} onClick={()=>toggleExpandAll(visible)}>{allVisibleExpanded(visible)?'Collapse all quotes':'Expand all quotes'}</OriginalButton></div>} renderExpandedRow={r=>expandedIds.has(r.id)?<div className="space-y-4 p-4">{r.detail()}</div>:null}/>)}
    </Panel>
    <Dialog.Root open={!!row} onOpenChange={open=>!open&&onClose()}><Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/10"/>
      <Dialog.Content data-slot="sheet-content" className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-full flex-col overflow-x-hidden overflow-y-auto border-l bg-popover p-0 text-popover-foreground shadow-lg sm:max-w-xl">
        {row&&<><div data-slot="sheet-header" className="flex flex-col gap-1.5 border-b p-5 pr-14"><StatusBadge tone={tone(row.stage)}>{row.status}</StatusBadge><Dialog.Title className="pt-2 text-lg font-medium">{row.origin} &rarr; {row.destination}</Dialog.Title><Dialog.Description className="text-sm text-muted-foreground">{row.reference} &middot; {row.member} &middot; {row.amount}</Dialog.Description></div><div className="space-y-5 p-5">{row.detail()}</div></>}
        <Dialog.Close asChild><Button variant="ghost" size="icon-sm" className="absolute right-4 top-4" aria-label="Close quote"><XIcon/></Button></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal></Dialog.Root>
    {overlays}
  </PageContainer>;
}

'use client';
import { useRouter } from 'next/navigation';
import { Truck, XIcon } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import StatusBadge from './original/components/status-badge';
import type {Tone} from './original/lib/status';
import { Button } from './original/components/ui/button';
import { customerLoadActions } from './my-loads-model';
import type { WorkspaceJob, WorkspaceBid } from '../useCompanyWorkspaceData';
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from '../../../../lib/jobs/workspaceJobStage';

export type Role = 'broker' | 'customer';
export type Filter = 'all' | 'draft' | 'open' | 'quoted' | 'awarded' | 'allocated' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
export const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'draft', label: 'Drafts' },
  { value: 'open', label: 'Published' }, { value: 'quoted', label: 'Quoted' },
  { value: 'awarded', label: 'Awarded' }, { value: 'allocated', label: 'Allocated' },
  { value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' },
  { value: 'expired', label: 'Expired' }, { value: 'cancelled', label: 'Cancelled' }
];
export const ref = (job: WorkspaceJob) => job.load_reference || job.load_ref || 'XDL-' + job.id.slice(0, 8).toUpperCase();
export const money = (value: number | null | undefined, currency = 'GBP') => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'GBP' }).format(value) : 'Not recorded';
export const when = (value?: string | null) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('en-GB', {dateStyle:'medium',timeStyle:'short'}) : 'Not recorded';
export const place = (town?: string | null, postcode?: string | null) => ({city: town || postcode || 'Not recorded', region: postcode || ''});
export const pending = (bids: WorkspaceBid[]) => bids.filter(b => b.status === 'submitted').length;
export const matches = (job: WorkspaceJob, count: number, filter: Filter) => {
  const stage = classifyWorkspaceJobStage(job);
  const status = normalizedJobStatus(job);
  if (filter === 'all') return true;
  if (filter === 'draft') return status === 'draft';
  if (filter === 'open') return stage === 'open' && status !== 'draft' && count === 0 && status !== 'quoted';
  if (filter === 'quoted') return stage === 'open' && status !== 'draft' && (count > 0 || status === 'quoted');
  return stage === filter;
};
export function tone(job: WorkspaceJob): Tone {
  switch (classifyWorkspaceJobStage(job)) {
    case 'open': return normalizedJobStatus(job) === 'draft' ? 'neutral' : 'primary';
    case 'awarded': case 'allocated': case 'completed': return 'success';
    case 'in_progress': return 'info';
    case 'cancelled': case 'disputed': return 'danger';
    case 'expired': return 'warning';
    default: return 'neutral';
  }
}
function Info({ label, value }: {label:string; value:string}) {
  return <div className="min-w-0 rounded-lg border p-2.5"><p className="text-muted-foreground">{label}</p><p className="break-words pt-0.5 font-medium text-foreground">{value}</p></div>;
}
// Original Hercules LoadDetailSheet composition. Radix is the installed dialog primitive;
// operational actions are the existing XDrive destinations, never Hercules demo mutations.
export function LoadDetailSheet({load, bids, quotesAvailable, onClose, role, canEdit}: {
  load: WorkspaceJob | null; bids: WorkspaceBid[]; quotesAvailable:boolean; onClose:()=>void; role:Role; canEdit:boolean;
}) {
  const router = useRouter();
  const stage = load && classifyWorkspaceJobStage(load);
  const customerActions = customerLoadActions(stage || "unknown", pending(bids), load?.awarded_carrier_company_id);
  const quotes = [...bids].sort((a,b)=>(a.bid_price_gbp??a.amount??Infinity)-(b.bid_price_gbp??b.amount??Infinity));
  const go = (href:string) => {onClose(); router.push(href);};
  return <Dialog.Root open={!!load} onOpenChange={open=>!open&&onClose()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/10"/>
      <Dialog.Content data-slot="sheet-content" className="hercules-original-surface fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col overflow-y-auto border-l bg-popover bg-clip-padding p-0 text-sm text-popover-foreground shadow-lg sm:max-w-xl">
        {load && <>
          <div data-slot="sheet-header" className="flex flex-col gap-1.5 border-b p-5 pr-14">
            <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge></div>
            <Dialog.Title className="pt-2 text-lg font-medium">{place(load.pickup_location,load.pickup_postcode).city} &rarr; {place(load.delivery_location,load.delivery_postcode).city}</Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground"><span className="font-mono">{ref(load)}</span> &middot; {load.client_name || 'Customer not recorded'}</Dialog.Description>
          </div>
          <div className="space-y-5 p-5">
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <Info label="Vehicle" value={(load.requested_vehicle_label || load.vehicle_type || 'Not recorded').replaceAll('_',' ')}/>
              <Info label="Weight" value={load.weight_kg == null ? load.weight || 'Not recorded' : String(load.weight_kg)+' kg'}/>
              <Info label="Pallets" value={load.pallets == null ? 'Not recorded' : String(load.pallets)}/>
              <Info label="Cargo" value={load.requested_cargo_label || load.cargo_type || 'Not recorded'}/>
              <Info label="Dimensions" value={load.dimensions || 'Not recorded'}/>
              <Info label="Budget" value={money(load.budget_amount)}/>
            </div>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Stops</h3>
              <ol className="relative space-y-2 border-l pl-4">
                <li className="relative"><span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#0E3FA9] ring-2 ring-card"/><p className="text-sm font-medium">Collect &middot; {place(load.pickup_location,load.pickup_postcode).city} {load.pickup_postcode}</p><p className="text-xs text-muted-foreground">{when(load.pickup_datetime)}</p></li>
                <li className="relative"><span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#F5A300] ring-2 ring-card"/><p className="text-sm font-medium">Deliver &middot; {place(load.delivery_location,load.delivery_postcode).city} {load.delivery_postcode}</p><p className="text-xs text-muted-foreground">{when(load.delivery_datetime)}</p></li>
              </ol>
            </section>
            {load.booking_reference && <button type="button" className="flex w-full items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-left" onClick={()=>go(role==='broker'?'/broker/jobs?job='+load.id:'/customer/jobs/'+load.id)}><Truck className="size-4 text-green-700"/><span className="flex-1 text-sm">Booking: <span className="font-mono font-semibold">{load.booking_reference}</span></span><StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge></button>}
            <div className="flex flex-wrap gap-2">
              {role==='broker' && <Button size="sm" onClick={()=>go('/broker/compare-quotes?job='+load.id)}>Quotes &amp; award</Button>}
              {role==='broker' && canEdit && <Button size="sm" variant="secondary" onClick={()=>go('/broker/jobs/'+load.id+'/edit')}>Edit Job</Button>}
              {role==='broker' && <Button size="sm" variant="secondary" onClick={()=>go('/broker/jobs?job='+load.id)}>Job view</Button>}
              {role==='broker' && stage==='completed' && <Button size="sm" variant="secondary" onClick={()=>go('/broker/pod-review')}>POD</Button>}
              {role==='customer' && customerActions.reviewQuotesHref && <Button size="sm" onClick={()=>go(customerActions.reviewQuotesHref!)}>Review quotes</Button>}
              {role==='customer' && <Button size="sm" variant="secondary" onClick={()=>go('/customer/jobs/'+load.id)}>{customerActions.detailLabel}</Button>}
            </div>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Compare quotes ({quotesAvailable?quotes.length:'Unavailable'})</h3>
              {!quotesAvailable ? <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Quote data unavailable or incomplete.</p> : quotes.length===0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No quotes recorded.</p> : <ul className="space-y-2">{quotes.map(q=><li key={q.id} className={'rounded-lg border p-3'+(q.status==='accepted'?' border-green-200 bg-green-50':'')}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-medium">{q.companies?.name || 'Carrier not recorded'}</p><p className="text-xs text-muted-foreground">{q.message || ''} &middot; {when(q.created_at)}</p></div><p className="font-semibold">{money(q.bid_price_gbp??q.amount,q.bid_price_gbp!=null?'GBP':q.currency||'GBP')}</p></div><div className="pt-2"><StatusBadge tone={q.status==='accepted'?'success':q.status==='rejected'?'danger':'neutral'}>{q.status}</StatusBadge></div></li>)}</ul>}
            </section>
          </div>
        </>}
        <Dialog.Close asChild><Button size="icon-sm" variant="ghost" className="absolute right-4 top-4" aria-label="Close"><XIcon/></Button></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

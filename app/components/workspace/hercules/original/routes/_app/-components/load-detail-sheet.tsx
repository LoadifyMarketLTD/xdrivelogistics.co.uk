'use client';
import { useRouter } from "next/navigation";
import { Copy, Truck } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { ref, money, when, place, loadVisibilityMeta, loadStatusMeta, pending, tone, type Role } from "../../../../my-loads-detail-adapter";
import { customerLoadActions } from "../../../../my-loads-model";
import type { WorkspaceJob, WorkspaceBid } from "../../../../../useCompanyWorkspaceData";
import { classifyWorkspaceJobStage, normalizedJobStatus, workspaceJobOperationalLabel } from "../../../../../../../../lib/jobs/workspaceJobStage";
import type {ReactNode} from "react";
import StatusBadge from "../../../components/status-badge";
import { Sheet,SheetContent,SheetDescription,SheetHeader,SheetTitle } from "../../../components/ui/sheet";
import { cn } from "../../../lib/utils";
export type PublicMarketplaceDetail = {
  id:string;reference:string; origin:string; destination:string; customer:string; distance:string;
  vehicleType:string;weight:string;pallets:string;cargo:string;budget:string;privateLabel:string|null;urgent:boolean;quoted:boolean;
  collection:string;delivery:string;notes:string;requirements:string;paymentTerms:string;hardPod:string;
};
export default function LoadDetailSheet({load,onClose,actions}:{load:PublicMarketplaceDetail|null;onClose:()=>void;actions:ReactNode}) {
 return <Sheet open={!!load} onOpenChange={open=>!open&&onClose()}>
  <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">{load?<LoadDetail load={load} actions={actions}/>:null}</SheetContent>
 </Sheet>;
}
function LoadDetail({load,actions}:{load:PublicMarketplaceDetail;actions:ReactNode}) {
 const stops=[{id:"collection",kind:"collection",place:load.origin,at:load.collection},{id:"delivery",kind:"delivery",place:load.destination,at:load.delivery}];
 return <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={load.quoted?"accent":"primary"}>{load.quoted?"Quoted":"Open"}</StatusBadge>
          <StatusBadge tone="info">{load.privateLabel||"Public exchange"}</StatusBadge>
          {load.urgent ? <StatusBadge tone="danger">ASAP</StatusBadge> : null}

        </div>
        <SheetTitle className="pt-2 text-lg">
          {load.origin} → {load.destination}
        </SheetTitle>
        <SheetDescription>
          <span className="font-mono">{load.reference}</span> · {load.customer}
           · {load.distance}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <Info label="Vehicle" value={load.vehicleType} />
          <Info label="Weight" value={load.weight} />
          <Info label="Pallets" value={load.pallets} />
          <Info label="Cargo" value={load.cargo} />
          <Info label="Dimensions" value="Not supplied" />
          <Info label="Budget" value={load.budget} />
        </div>
        <div className="flex flex-wrap gap-1.5">{load.requirements&&<StatusBadge tone="info" dot={false}>{load.requirements}</StatusBadge>}</div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Public collection and delivery areas</h3>
          <ol className="relative space-y-2 border-l pl-4">
            {stops.map((s, i) => (
              <li key={s.id} className="relative">
                <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-card", i === 0 ? "bg-blue-600" : "bg-orange-500")} />
                <p className="text-sm font-medium">
                  {s.kind === "collection" ? "Collect" : "Deliver"} · {s.place}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.at}
                </p>
              </li>
            ))}
          </ol>
          <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">{load.notes}</p>
        </section>

        <div className="grid grid-cols-2 gap-2 text-xs"><Info label="Payment terms" value={load.paymentTerms}/><Info label="Hard copy POD" value={load.hardPod}/></div>
        {actions}
      </div>
    </>;
}
function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <p className="text-muted-foreground">{label}</p>
      <p className="truncate pt-0.5 font-medium text-foreground">{value}</p>
    </div>
  );
}

type Props = { load: WorkspaceJob | null; bids: WorkspaceBid[]; quotesAvailable: boolean; onClose: () => void; role: Role; canEdit: boolean; canPost: boolean; adminActions?: ReactNode };
/** One load: carriers quote here, posters compare, award and repeat. */
export function OwnedLoadDetailSheet({ load, ...props }: Props) {
  return (
    <Sheet open={!!load} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:sm:max-w-xl" data-hercules-original-load-detail>{load ? <OwnedLoadDetail {...props} load={load} key={load.id} /> : null}</SheetContent>
    </Sheet>
  );
}

export function OwnedLoadDetail({ load, bids, quotesAvailable, onClose, role, canEdit, canPost, adminActions }: Omit<Props, "load"> & { load: WorkspaceJob }) {
  const router = useRouter();
  const stage = classifyWorkspaceJobStage(load);
  const status = normalizedJobStatus(load);
  const actions = customerLoadActions(stage, pending(bids.filter(q=>q.job_id===load.id)), load.awarded_carrier_company_id);
  const quotes = [...bids].filter(q => q.job_id === load.id).sort((a,b)=>(a.bid_price_gbp ?? Infinity)-(b.bid_price_gbp ?? Infinity));
  const go = (href: string) => { onClose(); router.push(href); };
  const canRepeat = role !== "driver" && canPost && ["delivered", "completed", "cancelled", "expired"].includes(status);
  const bookingHref = role === "driver" ? null : role === "broker" ? "/broker/jobs?job="+encodeURIComponent(load.id) : role === "admin" ? "/admin/jobs/"+encodeURIComponent(load.id) : "/customer/jobs/"+encodeURIComponent(load.id);

  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={loadStatusMeta(load,quotesAvailable?pending(quotes):0).tone}>{loadStatusMeta(load,quotesAvailable?pending(quotes):0).label}</StatusBadge>
          <StatusBadge tone={loadVisibilityMeta(load).tone} dot={false}>{loadVisibilityMeta(load).label}</StatusBadge>
        </div>
        <SheetTitle className="pt-2 text-lg">
          {place(load.pickup_location, load.pickup_postcode).city} → {place(load.delivery_location, load.delivery_postcode).city}
        </SheetTitle>
        <SheetDescription>
          <span className="font-mono">{ref(load)}</span> · {load.client_name || "Customer not recorded"}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <Info label="Vehicle" value={(load.requested_vehicle_label || load.vehicle_type || "Not recorded").replaceAll("_", " ")} />
          <Info label="Weight" value={load.weight_kg == null ? load.weight || "Not recorded" : String(load.weight_kg) + " kg"} />
          <Info label="Pallets" value={load.pallets == null ? "Not recorded" : String(load.pallets)} />
          <Info label="Cargo" value={load.requested_cargo_label || load.cargo_type || "Not recorded"} />
          <Info label="Dimensions" value={load.dimensions || "Not recorded"} />
          <Info label="Budget" value={money(load.budget_amount)} />
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Stops</h3>
          <ol className="relative space-y-2 border-l pl-4">
            {[{ kind: "Collect", city: load.pickup_location, postcode: load.pickup_postcode, at: load.pickup_datetime }, { kind: "Deliver", city: load.delivery_location, postcode: load.delivery_postcode, at: load.delivery_datetime }].map((stop, i) => (
              <li key={stop.kind} className="relative">
                <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-card", i === 0 ? "bg-xd-royal" : "bg-xd-gold")} />
                <p className="text-sm font-medium">{stop.kind} · {place(stop.city, stop.postcode).city}, {stop.postcode || ""}</p>
                <p className="text-xs text-muted-foreground">{when(stop.at)}</p>
              </li>
            ))}
          </ol>
        </section>

        {load.booking_reference && role==="driver"&&<div className="flex items-center gap-3 rounded-lg border border-xd-light-green/40 bg-xd-deep-green/10 p-3"><Truck className="size-4 text-xd-deep-green"/><span className="flex-1 text-sm">Booking created: <span className="font-mono font-semibold">{load.booking_reference}</span></span><StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge></div>}
        {load.booking_reference && bookingHref ? (
          <button type="button" onClick={() => go(bookingHref!)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-xd-light-green/40 bg-xd-deep-green/10 p-3 text-left hover:bg-xd-deep-green/10">
            <Truck className="size-4 text-xd-deep-green" />
            <span className="flex-1 text-sm">Booking created: <span className="font-mono font-semibold">{load.booking_reference}</span></span>
            <StatusBadge tone={tone(load)}>{workspaceJobOperationalLabel(load)}</StatusBadge>
          </button>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {role === "driver" && <Button size="sm" onClick={()=>go("/driver/quotes?scope=received")}>Review received quotes</Button>}{role === "broker" && <Button size="sm" onClick={() => go("/broker/compare-quotes?job="+encodeURIComponent(load.id))}>Quotes &amp; award</Button>}
          {role === "broker" && canEdit && <Button size="sm" variant="secondary" onClick={() => go("/broker/jobs/"+encodeURIComponent(load.id)+"/edit")}>Edit Job</Button>}
          {role === "broker" && <Button size="sm" variant="secondary" onClick={() => go(bookingHref!)}>Job view</Button>}
          {role === "broker" && stage === "completed" && <Button size="sm" variant="secondary" onClick={() => go("/broker/pod-review")}>POD</Button>}
          {role === "customer" && actions.reviewQuotesHref && <Button size="sm" onClick={() => go(actions.reviewQuotesHref!)}>Review quotes</Button>}
          {role === "customer" && <Button size="sm" variant="secondary" onClick={() => go(bookingHref!)}>{actions.detailLabel}</Button>}
          {role === "admin" && <><Button size="sm" onClick={()=>go("/admin/bids")}>Review received quotes</Button><Button size="sm" variant="secondary" onClick={()=>go(bookingHref!)}>Open full job details</Button>{canEdit&&<Button size="sm" variant="secondary" onClick={()=>go(bookingHref!+"/edit")}>Edit Job</Button>}{adminActions}</>}
          {canRepeat && <Button size="sm" variant="secondary" onClick={() => go("/"+role+"/post-load?sourceJob="+encodeURIComponent(load.id)+"&sourceAction=rebook")}><Copy className="size-3.5" /> Repeat load</Button>}
        </div>

        <section className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Compare quotes ({quotesAvailable ? quotes.length : "Unavailable"})</h3>
            {!quotesAvailable ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Quote data unavailable or incomplete.</p>
            ) : quotes.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {status === "draft" ? "Publish the draft to receive quotes." : "No quotes recorded."}
              </p>
            ) : (
              <ul className="space-y-2">
                {quotes.map((q, i) => {
                  const value = q.bid_price_gbp ?? q.amount;
                  const diff = q.bid_price_gbp != null && load.budget_amount && load.budget_amount > 0 ? ((q.bid_price_gbp - load.budget_amount) / load.budget_amount) * 100 : null;
                  return (
                    <li key={q.id} className={cn("rounded-lg border p-3", q.status === "accepted" && "border-xd-light-green/50 bg-xd-deep-green/10", (q.status === "declined" || q.status === "rejected" || q.status === "withdrawn") && "opacity-60")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {q.companies?.name || "Carrier not recorded"}
                            {i === 0 && q.status === "submitted" && value != null && quotes.every(x => x.bid_price_gbp != null) ? <span className="ml-2 rounded bg-xd-deep-green/15 px-1.5 py-0.5 text-[10px] font-semibold text-xd-deep-green uppercase">Lowest</span> : null}
                          </p>
                          <p className="text-xs text-muted-foreground">{q.message || ""} · {when(q.created_at)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{money(value, q.bid_price_gbp != null ? "GBP" : q.currency || "GBP")}</p>
                          {diff != null ? <p className={cn("text-[11px]", diff > 0 ? "text-xd-danger" : "text-xd-deep-green")}>{diff > 0 ? "+" : ""}{diff.toFixed(0)}% vs budget</p> : null}
                        </div>
                      </div>
                      <div className="pt-2"><StatusBadge tone={q.status === "accepted" ? "success" : q.status === "rejected" ? "danger" : "neutral"}>{q.status}</StatusBadge></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
      </div>
    </>
  );
}

'use client';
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

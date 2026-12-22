'use client';
import { useState, type ReactNode } from "react";
import { Clock, Lock, MapPin, Package, Send, Weight, Zap } from "lucide-react";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Button } from "../../components/ui/button";
import { NativeSelect, NativeSelectOption } from "../../components/ui/native-select";
import { formatNumber } from "../../lib/format";
import type { RegisterQuickFilters, RegisterSummary } from "../../../../../../../lib/marketplaceRegister";
type Filter = "live" | "urgent" | "private" | "quoted_by_me";
type When = "any" | "today" | "tomorrow" | "week";
const DAY = 86_400_000;
export type MarketplaceCard = {id:string; reference:string; origin:string; destination:string; region:string; vehicleType:string; cargo:string; postedBy:string; collectionAt:string|null; collectionLabel:string; weight:string; distance:string; budget:string; privateLabel:string|null; urgent:boolean; quoted:boolean};
export function marketplacePageFilter(l: MarketplaceCard, filter: Filter, search: string, region: string, vehicle: string, when: When, now: number) {
  const t = (l.collectionAt ? Date.parse(l.collectionAt) : NaN) - now;
  if (filter === "urgent" && !l.urgent || filter === "private" && !l.privateLabel || filter === "quoted_by_me" && !l.quoted) return false;
  if (region !== "all" && l.region !== region || vehicle !== "all" && l.vehicleType !== vehicle) return false;
  if (when !== "any" && (!Number.isFinite(t) || t < 0 || (when === "today" ? t >= DAY : when === "tomorrow" ? t < DAY || t >= DAY * 2 : t >= DAY * 7))) return false;
  const needle=search.trim().toLowerCase();
  return !needle || [l.reference,l.origin,l.destination,l.postedBy,l.vehicleType,l.cargo].some(v=>v.toLowerCase().includes(needle));
}
type Props = {/** Destination of the quotes figure for the current role. */ quotesHref?:string; /** False when the role's feed does not carry load visibility. */ privateKnown?:boolean; register?:RegisterSummary|null; quick?:RegisterQuickFilters; onQuickChange?:(value:RegisterQuickFilters)=>void; live:MarketplaceCard[]; total:number; complete:boolean; loaded:boolean; loading:boolean; postedValue:string|null; canPost:boolean; onPost:()=>void; onOpen:(id:string)=>void; details:(id:string)=>ReactNode; controls:ReactNode; advanced:ReactNode; pagination:ReactNode; map:((ids:string[])=>ReactNode)|null};
export default function MarketplacePage(p:Props) {
  const {live}=p;
  const [localFilter,setLocalFilter]=useState<Filter>("live");
  const [localSearch,setLocalSearch]=useState("");
  const [localRegion,setLocalRegion]=useState("all");
  const [localVehicle,setLocalVehicle]=useState("all");
  const [localWhen,setLocalWhen]=useState<When>("any");
  const local={filter:localFilter,search:localSearch,region:localRegion,vehicle:localVehicle,when:localWhen};
  const {filter,search,region,vehicle,when}=p.quick??local;
  const setFilter=(v:Filter)=>p.onQuickChange?p.onQuickChange({...p.quick??local,filter:v}):setLocalFilter(v);
  const setSearch=(v:string)=>p.onQuickChange?p.onQuickChange({...p.quick??local,search:v}):setLocalSearch(v);
  const setRegion=(v:string)=>p.onQuickChange?p.onQuickChange({...p.quick??local,region:v}):setLocalRegion(v);
  const setVehicle=(v:string)=>p.onQuickChange?p.onQuickChange({...p.quick??local,vehicle:v}):setLocalVehicle(v);
  const setWhen=(v:When)=>p.onQuickChange?p.onQuickChange({...p.quick??local,when:v}):setLocalWhen(v);
  const regions=p.register?.regions??[...new Set(live.map(l=>l.region).filter(Boolean))].sort();
  const vehicles=p.register?.vehicles??[...new Set(live.map(l=>l.vehicleType))].sort();
  const loads=p.quick?live:live.filter(l=>marketplacePageFilter(l,filter,search,region,vehicle,when,Date.now()));
  const urgent=p.register?.urgent??live.filter(l=>l.urgent).length;
  const privateCount=p.register?.privateCount??live.filter(l=>l.privateLabel).length;
  const mineCount=p.register?.quoted??live.filter(l=>l.quoted).length;
  const count=(n:number)=>p.loaded&&!p.loading&&(p.quick?p.register!=null:p.complete)?formatNumber(n):null;
  const liveCount=p.register?.live??p.total;
  const posted=p.register?.postedValue;
  const value=p.quick?(posted?new Intl.NumberFormat("en-GB",{style:"currency",currency:posted.currency}).format(posted.amount):null):p.postedValue;
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Freight exchange"
        title="Find Loads"
        description="Work posted to the XDrive network by customers and brokers, including private group and direct invitations. No commission or booking fee."
        actions={p.canPost ? <Button onClick={p.onPost}>Post load</Button> : null}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <NativeSelect size="sm" aria-label="Collection postcode area" value={region} onChange={(e) => setRegion(e.target.value)}>
              <NativeSelectOption value="all">All postcode areas</NativeSelectOption>
              {regions.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
            </NativeSelect>
            <NativeSelect size="sm" aria-label="Vehicle category" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
              <NativeSelectOption value="all">All vehicles</NativeSelectOption>
              {vehicles.map((v) => <NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>)}
            </NativeSelect>
            <NativeSelect size="sm" aria-label="Collection date" value={when} onChange={(e) => setWhen(e.target.value as When)}>
              <NativeSelectOption value="any">Any date</NativeSelectOption>
              <NativeSelectOption value="today">Next 24 hours</NativeSelectOption>
              <NativeSelectOption value="tomorrow">24 to 48 hours</NativeSelectOption>
              <NativeSelectOption value="week">Next 7 days</NativeSelectOption>
            </NativeSelect>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live loads" value={count(liveCount)} icon={Package} />
        <KpiCard label="ASAP" value={count(urgent)} icon={Zap} tone="danger" />
        <KpiCard label="Posted value" value={p.loaded && !p.loading && (p.quick ? p.register!=null : p.complete) ? value : null} icon={MapPin} tone="info" />
        <KpiCard label="My live quotes" value={count(mineCount)} icon={Send} tone="accent" to={p.quotesHref ?? "/admin/exchange-quotes"} />
      </div>

      {p.advanced}
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Reference, city, cargo, customer…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "live", label: "All live", count: liveCount },
            { value: "urgent", label: "ASAP", count: urgent },
            ...(p.privateKnown === false ? [] : [{ value: "private" as const, label: "Private and direct", count: privateCount }]),
            { value: "quoted_by_me" as const, label: "Quoted by me", count: mineCount },
          ]}
        />
        {p.controls}
        {!p.quick && !p.complete && <p className="px-4 py-2 text-sm text-muted-foreground">Quick filters apply to this page. Use search filters for all results.</p>}
        {p.loading ? <p role="status" className="p-10 text-center">Loading loads...</p> : p.map ? p.map(loads.map(l => l.id)) : loads.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No loads match these filters. Widen the region, vehicle or date.</p>
        ) : (
          <div className="grid gap-3 p-4 md:grid-cols-2 2xl:grid-cols-3">
            {loads.map((l) => {

              const mine = l.quoted;
              return (
                <article key={l.id} className="flex flex-col gap-2">
                <button type="button"
                  onClick={() => p.onOpen(l.id)}
                  className="group flex w-full cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md hover:shadow-blue-900/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">{l.reference}</span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {l.urgent ? <StatusBadge tone="danger">ASAP</StatusBadge> : null}
                      {l.privateLabel ? (
                        <StatusBadge tone="info">
                          <Lock className="size-3" /> {l.privateLabel}
                        </StatusBadge>
                      ) : null}
                      {mine ? <StatusBadge tone="accent">Quoted</StatusBadge> : <StatusBadge tone="primary">Open</StatusBadge>}
                    </div>
                  </div>
                  <div>
                    <p className="text-base font-semibold group-hover:text-primary">
                      {l.origin} → {l.destination}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {l.distance} · {l.postedBy}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2.5 text-xs">
                    <span className="flex items-center gap-1"><Clock className="size-3 shrink-0 text-muted-foreground" />{l.collectionLabel}</span>
                    <span className="flex items-center gap-1"><Weight className="size-3 shrink-0 text-muted-foreground" />{l.weight}</span>
                    <span className="flex items-center gap-1"><Package className="size-3 shrink-0 text-muted-foreground" />{l.vehicleType}</span>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase">Budget</p>
                      <p className="text-lg font-semibold">{l.budget}</p>
                    </div>

                  </div>
                </button>
                {p.details(l.id)}
                </article>
              );
            })}
          </div>
        )}
        {p.pagination}
      </Panel>
    </PageContainer>
  );
}

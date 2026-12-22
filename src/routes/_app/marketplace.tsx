import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Clock, Lock, MapPin, Package, Send, Weight, Zap } from "lucide-react";
import { z } from "zod";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches, sum } from "@/lib/collections.ts";
import { VEHICLE_TYPES } from "@/lib/demo/generate.ts";
import { roadMiles } from "@/lib/demo/places.ts";
import { formatDateTime, formatMoney, formatNumber, plural } from "@/lib/format.ts";
import { LOAD_STATUS, LOAD_VISIBILITY } from "@/lib/status.ts";
import PostLoadDialog from "./-components/post-load-dialog.tsx";
import LoadDetailSheet from "./-components/load-detail-sheet.tsx";

export const Route = createFileRoute("/_app/marketplace")({
  validateSearch: z.object({ load: z.string().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Find loads | XDrive Operations" }] }),
  component: MarketplacePage,
});

type Filter = "live" | "urgent" | "private" | "quoted_by_me";
type When = "any" | "today" | "tomorrow" | "week";
const DAY = 86_400_000;

function MarketplacePage() {
  const { data, index, actor, can, anchor } = useOps();
  const { load: loadParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("live");
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("all");
  const [vehicle, setVehicle] = useState("all");
  const [when, setWhen] = useState<When>("any");
  const [posting, setPosting] = useState(false);

  const me = actor.driverId ? index.driverById.get(actor.driverId) : undefined;
  const live = data.loads.filter((l) => (l.status === "open" || l.status === "quoted") && l.postedBy !== actor.party);
  const myQuoteLoads = new Set(data.quotes.filter((q) => q.carrier === actor.party && q.status === "pending").map((q) => q.loadId));
  const regions = [...new Set(live.map((l) => l.origin.region))].sort();

  const inWindow = (iso: string) => {
    const t = Date.parse(iso) - anchor;
    if (when === "today") return t < DAY;
    if (when === "tomorrow") return t >= DAY * 0.5 && t < DAY * 2;
    if (when === "week") return t < DAY * 7;
    return true;
  };

  const loads = live
    .filter((l) => filter !== "urgent" || l.urgent)
    .filter((l) => filter !== "private" || l.visibility !== "public")
    .filter((l) => filter !== "quoted_by_me" || myQuoteLoads.has(l.id))
    .filter((l) => (region === "all" || l.origin.region === region) && (vehicle === "all" || l.vehicleType === vehicle) && inWindow(l.collectionAt))
    .filter((l) => matches(search, l.reference, l.origin.city, l.destination.city, l.postedBy, l.vehicleType, l.cargo))
    .map((l) => ({ l, dead: me ? roadMiles(me.location, l.origin) : null }))
    .sort((a, b) => Number(b.l.urgent) - Number(a.l.urgent) || (a.dead ?? 0) - (b.dead ?? 0) || a.l.collectionAt.localeCompare(b.l.collectionAt));

  const selected = loadParam ? index.loadById.get(loadParam) ?? null : null;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Freight exchange"
        title="Find Loads"
        description="Work posted to the XDrive network by customers and brokers, including private group and direct invitations. No commission or booking fee."
        actions={can("load.post") ? <Button onClick={() => setPosting(true)}>Post load</Button> : null}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <NativeSelect size="sm" aria-label="Collection region" value={region} onChange={(e) => setRegion(e.target.value)}>
              <NativeSelectOption value="all">All regions</NativeSelectOption>
              {regions.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
            </NativeSelect>
            <NativeSelect size="sm" aria-label="Vehicle category" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
              <NativeSelectOption value="all">All vehicles</NativeSelectOption>
              {VEHICLE_TYPES.map((v) => <NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>)}
            </NativeSelect>
            <NativeSelect size="sm" aria-label="Collection date" value={when} onChange={(e) => setWhen(e.target.value as When)}>
              <NativeSelectOption value="any">Any date</NativeSelectOption>
              <NativeSelectOption value="today">Next 24 hours</NativeSelectOption>
              <NativeSelectOption value="tomorrow">Tomorrow</NativeSelectOption>
              <NativeSelectOption value="week">Next 7 days</NativeSelectOption>
            </NativeSelect>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live loads" value={formatNumber(live.length)} icon={Package} />
        <KpiCard label="Urgent" value={formatNumber(live.filter((l) => l.urgent).length)} icon={Zap} tone="danger" />
        <KpiCard label="Posted value" value={formatMoney(sum(live, (l) => l.budgetPence))} icon={MapPin} tone="info" />
        <KpiCard label="My live quotes" value={can("quote.submit") ? formatNumber(myQuoteLoads.size) : null} icon={Send} tone="accent" to="/quotes" />
      </div>

      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Reference, city, cargo, customer…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "live", label: "All live", count: live.length },
            { value: "urgent", label: "Urgent", count: live.filter((l) => l.urgent).length },
            { value: "private", label: "Private and direct", count: live.filter((l) => l.visibility !== "public").length },
            ...(can("quote.submit") ? [{ value: "quoted_by_me" as const, label: "Quoted by me", count: myQuoteLoads.size }] : []),
          ]}
        />
        {loads.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No loads match these filters. Widen the region, vehicle or date.</p>
        ) : (
          <div className="grid gap-3 p-4 md:grid-cols-2 2xl:grid-cols-3">
            {loads.map(({ l, dead }) => {
              const quotes = index.quotesByLoadId.get(l.id) ?? [];
              const mine = myQuoteLoads.has(l.id);
              return (
                <button
                  type="button"
                  key={l.id}
                  onClick={() => void navigate({ search: { load: l.id }, replace: true })}
                  className="group flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md hover:shadow-xd-navy/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">{l.reference}</span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {l.urgent ? <StatusBadge tone="danger">Urgent</StatusBadge> : null}
                      {l.visibility !== "public" ? (
                        <StatusBadge tone={LOAD_VISIBILITY[l.visibility].tone}>
                          <Lock className="size-3" /> {LOAD_VISIBILITY[l.visibility].label}
                        </StatusBadge>
                      ) : null}
                      {mine ? <StatusBadge tone="accent">Quoted</StatusBadge> : <StatusBadge tone={LOAD_STATUS[l.status].tone}>{LOAD_STATUS[l.status].label}</StatusBadge>}
                    </div>
                  </div>
                  <div>
                    <p className="text-base font-semibold group-hover:text-primary">
                      {l.origin.city} → {l.destination.city}
                      {l.stops.length > 2 ? <span className="text-xs font-normal text-muted-foreground"> · {l.stops.length - 1} drops</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      ~{l.distanceMiles} mi loaded{dead !== null ? ` · ~${dead} mi empty from ${me?.location.city}` : ""} (estimated) · {l.postedBy}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2.5 text-xs">
                    <span className="flex items-center gap-1"><Clock className="size-3 shrink-0 text-muted-foreground" />{formatDateTime(l.collectionAt)}</span>
                    <span className="flex items-center gap-1"><Weight className="size-3 shrink-0 text-muted-foreground" />{formatNumber(l.weightKg)} kg</span>
                    <span className="flex items-center gap-1"><Package className="size-3 shrink-0 text-muted-foreground" />{l.vehicleType}</span>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase">Budget</p>
                      <p className="text-lg font-semibold">{formatMoney(l.budgetPence)}</p>
                    </div>
                    <p className="text-[11px] text-muted-foreground uppercase">{plural(quotes.length, "quote")}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Panel>
      <LoadDetailSheet load={selected} onClose={() => void navigate({ search: {}, replace: true })} />
      <PostLoadDialog open={posting} onOpenChange={setPosting} />
    </PageContainer>
  );
}

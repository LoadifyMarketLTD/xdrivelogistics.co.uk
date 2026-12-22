import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ClipboardList, FileClock, Handshake, MapPin, PackageCheck, PoundSterling, Truck, TrendingUp } from "lucide-react";
import JobList from "@/components/job-list.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { sum } from "@/lib/collections.ts";
import { formatCompactMoney, formatDateTime, formatMoney, formatNumber, formatPct, plural } from "@/lib/format.ts";
import { computeKpis } from "@/lib/kpis.ts";
import { useTenantAnalytics } from "@/hooks/use-tenant-analytics.ts";
import { brokerMargin } from "@/domain/pricing.ts";
import { LOAD_STATUS, POD_STATUS } from "@/lib/status.ts";

/** Broker and Customer: the shipper side of the exchange. */
export default function ShipperDashboard({ broker }: { broker: boolean }) {
  const { data, index, actor } = useOps();
  const [jobId, setJobId] = useState<string | null>(null);
  const k = useMemo(() => computeKpis(data), [data]);
  const onTime = useTenantAnalytics().totals.onTimePct;
  const myLoads = data.loads.filter((l) => l.postedBy === actor.party);
  const awaitingDecision = myLoads.filter((l) => l.status === "quoted");
  const receivedQuotes = data.quotes.filter((q) => q.status === "pending" && myLoads.some((l) => l.id === q.loadId));
  const payable = data.invoices.filter((i) => i.customer === actor.party && ["sent", "overdue"].includes(i.status));
  const brokered = data.jobs.filter((j) => j.bookedBy === actor.party && j.customer !== actor.party && j.status !== "cancelled");
  // Margin only over jobs where the broker has entered a charge; none is derived.
  const priced = brokered.filter((j) => j.chargePence !== null);
  const unpriced = brokered.length - priced.length;
  const margin = sum(priced, (j) => brokerMargin(j) ?? 0);
  const revenue = sum(priced, (j) => j.chargePence ?? 0);
  const recentPods = data.pods.filter((p) => p.status !== "awaiting").slice(0, 5);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Loads posted" value={formatNumber(myLoads.length)} icon={Handshake} to="/loads" hint={`${myLoads.filter((l) => l.status === "draft").length} drafts`} />
        <KpiCard label="Quotes to review" value={formatNumber(receivedQuotes.length)} icon={ClipboardList} tone="accent" to="/loads" hint={`${plural(awaitingDecision.length, "load")}`} />
        <KpiCard label="Active shipments" value={formatNumber(k.active.length)} icon={Truck} to="/tracking" hint={`${k.delayed.length} delayed`} />
        <KpiCard label="Delivered (14d)" value={formatNumber(k.delivered.length)} icon={PackageCheck} tone="success" to="/pod" />
        {broker ? (
          <>
            <KpiCard label="Brokered revenue" value={formatCompactMoney(revenue)} icon={PoundSterling} tone="info" to="/finance" hint={unpriced ? `${plural(unpriced, "job")} without a charge` : "All jobs priced"} />
            <KpiCard label="Gross margin" value={revenue ? formatPct((margin / revenue) * 100) : null} icon={TrendingUp} tone="success" hint={`${formatMoney(margin)} on priced jobs`} to="/analytics" />
          </>
        ) : (
          <>
            <KpiCard label="To pay" value={formatCompactMoney(sum(payable, (i) => i.netPence + i.vatPence))} icon={FileClock} tone="warning" to="/finance" hint={`${plural(payable.length, "invoice")}`} />
            <KpiCard label="On-time drops" value={onTime === null ? null : formatPct(onTime)} icon={MapPin} tone="success" hint="Your shipments, 4 weeks" />
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Quotes awaiting your decision" description="Compare and award from My loads" actions={<Link to="/loads" className="cursor-pointer text-xs font-medium text-primary hover:underline">My loads</Link>}>
          <ul className="divide-y">
            {awaitingDecision.slice(0, 6).map((l) => {
              const quotes = (index.quotesByLoadId.get(l.id) ?? []).filter((q) => q.status === "pending");
              const best = quotes.length ? Math.min(...quotes.map((q) => q.amountPence)) : null;
              return (
                <li key={l.id}>
                  <Link to="/loads" search={{ load: l.id }} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.origin.city} → {l.destination.city}</p>
                      <p className="truncate text-xs text-muted-foreground">{l.reference} · collect {formatDateTime(l.collectionAt)} · {plural(quotes.length, "quote")}</p>
                    </div>
                    <span className="text-right">
                      <span className="block text-sm font-semibold text-xd-deep-green">{best ? formatMoney(best) : "-"}</span>
                      <span className="block text-[11px] text-muted-foreground">budget {formatMoney(l.budgetPence)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {awaitingDecision.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No quotes waiting.</li> : null}
          </ul>
        </Panel>
        <Panel title="Active shipments" description="Open a booking for tracking and lifecycle" actions={<Link to="/tracking" className="cursor-pointer text-xs font-medium text-primary hover:underline">Tracking</Link>}>
          <JobList jobs={k.active.slice(0, 6)} onOpen={setJobId} empty="No active shipments." />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="My loads" description="Latest postings">
          <ul className="divide-y">
            {myLoads.slice(0, 6).map((l) => (
              <li key={l.id}>
                <Link to="/loads" search={{ load: l.id }} className="flex cursor-pointer items-center justify-between gap-2 px-4 py-2.5 hover:bg-muted/40">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{l.origin.city} → {l.destination.city}</span>
                    <span className="block text-xs text-muted-foreground">{l.reference} · {l.vehicleType}</span>
                  </span>
                  <StatusBadge tone={LOAD_STATUS[l.status].tone}>{LOAD_STATUS[l.status].label}</StatusBadge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recent proof of delivery" actions={<Link to="/pod" className="cursor-pointer text-xs font-medium text-primary hover:underline">All POD</Link>}>
          <ul className="divide-y">
            {recentPods.map((p) => {
              const j = index.jobById.get(p.jobId);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setJobId(p.jobId)} className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-muted/40">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{j?.reference} · {p.location.city}</span>
                      <span className="block truncate text-xs text-muted-foreground">{p.recipientName ? `Signed by ${p.recipientName}` : p.note}</span>
                    </span>
                    <StatusBadge tone={POD_STATUS[p.status].tone}>{POD_STATUS[p.status].label}</StatusBadge>
                  </button>
                </li>
              );
            })}
            {recentPods.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No deliveries yet.</li> : null}
          </ul>
        </Panel>
      </div>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </>
  );
}

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, ClipboardList, Gauge, MapPinned, PackageSearch, PoundSterling, Radio, Star, Truck } from "lucide-react";
import AlertItem from "@/components/alert-item.tsx";
import JobList from "@/components/job-list.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { sum } from "@/lib/collections.ts";
import { roadMiles } from "@/lib/demo/places.ts";
import { formatCompactMoney, formatDateTime, formatMoney, formatNumber, formatPct, plural } from "@/lib/format.ts";
import { computeKpis } from "@/lib/kpis.ts";
import { GPS_STATUS, QUOTE_STATUS } from "@/lib/status.ts";

const PanelLink = ({ to, children }: { to: "/marketplace" | "/quotes" | "/jobs" | "/alerts" | "/finance" | "/diary"; children: string }) => (
  <Link to={to} className="cursor-pointer text-xs font-medium text-primary hover:underline">
    {children}
  </Link>
);

/** Owner Driver: the canonical commercial and operational workspace. */
export default function OwnerDriverDashboard() {
  const { data, index, actor } = useOps();
  const [jobId, setJobId] = useState<string | null>(null);
  const k = useMemo(() => computeKpis(data), [data]);
  const me = actor.driverId ? index.driverById.get(actor.driverId) : undefined;
  const myQuotes = data.quotes.filter((q) => q.carrier === actor.party);
  const pending = myQuotes.filter((q) => q.status === "pending");
  const decided = myQuotes.filter((q) => q.status === "accepted" || q.status === "declined");
  const won = myQuotes.filter((q) => q.status === "accepted");
  const unpaid = data.invoices.filter((i) => i.issuer === actor.party && ["sent", "overdue", "processing"].includes(i.status));

  // Loads matching the driver's vehicle near their position, before quoting.
  const vehicle = me ? index.vehicleById.get(me.vehicleId) : undefined;
  const quotable = data.loads.filter((l) => (l.status === "open" || l.status === "quoted") && l.postedBy !== actor.party);
  const matches = quotable
    .filter((l) => !vehicle || l.vehicleType === vehicle.type || l.weightKg <= vehicle.payloadKg)
    .map((l) => ({ l, dead: me ? roadMiles(me.location, l.origin) : 0 }))
    .sort((a, b) => a.dead - b.dead)
    .slice(0, 5);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Matching loads" value={formatNumber(quotable.filter((l) => !vehicle || l.weightKg <= vehicle.payloadKg).length)} icon={PackageSearch} to="/marketplace" hint="Fit your vehicle" />
        <KpiCard label="Live quotes" value={formatNumber(pending.length)} icon={ClipboardList} tone="warning" to="/quotes" />
        <KpiCard label="Win rate" value={decided.length ? formatPct((won.length / decided.length) * 100) : null} icon={Star} tone="success" hint={`${won.length} won of ${decided.length} decided`} to="/quotes" />
        <KpiCard label="Active jobs" value={formatNumber(k.active.length)} icon={Truck} to="/jobs" hint={`${k.live.length} on the road`} />
        <KpiCard label="Unpaid" value={formatCompactMoney(sum(unpaid, (i) => i.netPence + i.vatPence))} icon={PoundSterling} tone="danger" to="/finance" hint={`${plural(unpaid.length, "invoice")}`} />
        <KpiCard label="Rating" value={me ? me.rating.toFixed(1) : null} icon={Star} tone="accent" hint="Customer reviews" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Loads near you" description={me ? `Nearest collections to ${me.location.city} for your ${vehicle?.type ?? "vehicle"}` : "Nearest collections"} actions={<PanelLink to="/marketplace">Find loads</PanelLink>}>
          <ul className="divide-y">
            {matches.map(({ l, dead }) => (
              <li key={l.id}>
                <Link to="/marketplace" search={{ load: l.id }} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                  <MapPinned className="size-4 shrink-0 text-xd-gold" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.origin.city} → {l.destination.city}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      ~{dead} mi empty · ~{l.distanceMiles} mi loaded (estimated) · {formatDateTime(l.collectionAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">{formatMoney(l.budgetPence)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="My position" description="Demonstration GPS for this persona" bodyClassName="space-y-3 p-4">
          {me ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{me.location.city}, {me.location.region}</span>
                <StatusBadge tone={GPS_STATUS.demo.tone}>{GPS_STATUS.demo.label}</StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground">
                Last update {formatDateTime(me.gps.updatedAt)} · reported as {GPS_STATUS[me.gps.status].label.toLowerCase()} by the simulator. Not a real device position.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border p-2.5"><p className="text-muted-foreground">Vehicle</p><p className="font-medium">{vehicle?.registration} · {vehicle?.type}</p></div>
                <div className="rounded-lg border p-2.5"><p className="text-muted-foreground">Hours today</p><p className="font-medium">{me.hoursToday.toFixed(1)} / {ASSUMPTIONS.dailyDrivingLimitHours.value}h <span className="font-normal text-muted-foreground">(unconfirmed reference)</span></p></div>
              </div>
              <Link to="/availability" className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                <Radio className="size-3.5" /> Update availability
              </Link>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Position unavailable.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="My jobs" description="Active and upcoming bookings" actions={<PanelLink to="/jobs">All jobs</PanelLink>}>
          <JobList jobs={k.active.slice(0, 6)} onOpen={setJobId} empty="No active jobs. Win work on the exchange." />
        </Panel>
        <Panel title="Submitted quotes" description="Your latest bids" actions={<PanelLink to="/quotes">All quotes</PanelLink>}>
          <ul className="divide-y">
            {myQuotes.slice(0, 6).map((q) => {
              const l = index.loadById.get(q.loadId);
              return (
                <li key={q.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l ? `${l.origin.city} → ${l.destination.city}` : q.loadId}</p>
                    <p className="text-xs text-muted-foreground">{l?.reference} · {formatDateTime(q.submittedAt)}</p>
                  </div>
                  <span className="text-sm font-semibold">{formatMoney(q.amountPence)}</span>
                  <StatusBadge tone={QUOTE_STATUS[q.status].tone}>{QUOTE_STATUS[q.status].label}</StatusBadge>
                </li>
              );
            })}
            {myQuotes.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No quotes submitted yet.</li> : null}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Alerts" description={`${index.openAlerts.length} open`} actions={<PanelLink to="/alerts">View all</PanelLink>} className="xl:col-span-2">
          <div className="divide-y">
            {index.openAlerts.slice(0, 4).map((a) => (
              <AlertItem key={a.id} alert={a} onOpenJob={setJobId} />
            ))}
            {index.openAlerts.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">No open alerts.</p> : null}
          </div>
        </Panel>
        <Panel title="This week" bodyClassName="grid grid-cols-2 gap-px bg-border">
          {[
            { label: "Collections booked", value: k.upcoming.length, icon: CalendarCheck },
            { label: "Delivered (14d)", value: k.delivered.length, icon: Truck },
            { label: "POD to complete", value: k.podIssues.length, icon: ClipboardList },
            { label: "Utilisation", value: k.fleetUtilisationPct === null ? "Unavailable" : formatPct(k.fleetUtilisationPct), icon: Gauge },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-1.5 bg-card p-4">
              <s.icon className="size-4 text-muted-foreground" />
              <span className="text-xl font-semibold tracking-tight">{s.value}</span>
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
          ))}
        </Panel>
      </div>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </>
  );
}

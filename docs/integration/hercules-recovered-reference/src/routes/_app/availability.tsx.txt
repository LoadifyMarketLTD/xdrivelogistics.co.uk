import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Minus } from "lucide-react";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatDayLong } from "@/lib/format.ts";
import { DRIVER_STATUS } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { DriverStatus } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/availability")({
  head: () => ({ meta: [{ title: "Driver availability | XDrive Operations" }] }),
  component: AvailabilityPage,
});

const DAY = 86_400_000;
type Filter = "all" | DriverStatus;

function AvailabilityPage() {
  const { data, run, anchor, can, actor } = useOps();
  const editable = (driverId: string) => can("availability.manage") || (can("availability.own") && driverId === actor.driverId);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const dow = (new Date(anchor).getUTCDay() + 6) % 7;
  const days = Array.from({ length: 7 }, (_, i) => new Date(anchor + (i - dow) * DAY).toISOString());
  const rows = data.drivers.filter((d) => (filter === "all" || d.status === filter) && matches(search, d.name, d.company, d.homeBase));
  const perDay = days.map((_, i) => data.drivers.filter((d) => d.weekAvailability[i]).length);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Resources"
        title="Driver Availability"
        description="Current status and weekly availability. Managers can plan any driver; drivers update their own days."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(DRIVER_STATUS) as DriverStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(filter === s ? "all" : s)}
            className={cn(
              "flex cursor-pointer items-center justify-between rounded-xl border bg-card p-4 text-left transition-shadow hover:shadow-sm",
              filter === s && "ring-2 ring-primary",
            )}
          >
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{DRIVER_STATUS[s].label}</p>
              <p className="pt-1 text-2xl font-semibold">{data.drivers.filter((d) => d.status === s).length}</p>
            </div>
            <StatusBadge tone={DRIVER_STATUS[s].tone}>now</StatusBadge>
          </button>
        ))}
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Driver, company, base…"
          value={filter}
          onChange={setFilter}
          filters={[{ value: "all", label: "All drivers", count: data.drivers.length }]}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left">Driver</th>
                <th className="px-4 py-2.5 text-left">Now</th>
                {days.map((d, i) => (
                  <th key={d} className={cn("px-2 py-2.5 text-center", i === dow && "text-primary")}>
                    {formatDayLong(d).split(",")[0]}
                    <span className="block text-[10px] font-normal normal-case">{perDay[i]} free</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((d) => (
                <tr key={d.id} className="hover:bg-muted/30">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">{d.company} · base {d.homeBase}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge tone={DRIVER_STATUS[d.status].tone}>{DRIVER_STATUS[d.status].label}</StatusBadge>
                  </td>
                  {d.weekAvailability.map((avail, i) => (
                    <td key={i} className="px-1.5 py-2">
                      <button
                        type="button"
                        aria-label={`Toggle ${d.name} availability`}
                        disabled={!editable(d.id)}
                        onClick={() => run({ type: "toggleAvailability", driverId: d.id, day: i }, `${d.name} marked ${avail ? "unavailable" : "available"} on ${formatDayLong(days[i])}`)}
                        className={cn(
                          "flex h-9 w-full cursor-pointer items-center disabled:cursor-not-allowed disabled:opacity-60 justify-center rounded-md transition-colors",
                          avail ? "bg-xd-deep-green/15 text-xd-deep-green hover:bg-xd-deep-green/25" : "bg-muted text-muted-foreground/50 hover:bg-slate-200",
                          i === dow && "ring-1 ring-primary/40",
                        )}
                      >
                        {avail ? <Check className="size-4" /> : <Minus className="size-4" />}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="p-10 text-center text-sm text-muted-foreground">No drivers match.</p> : null}
        </div>
      </Panel>
    </PageContainer>
  );
}

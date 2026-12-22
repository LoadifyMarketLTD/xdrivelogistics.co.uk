import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Star, Truck, UserCheck, Users, Wrench } from "lucide-react";
import DataTable, { type Column } from "@/components/data-table.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import ProgressBar from "@/components/progress-bar.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Avatar, AvatarFallback } from "@/components/ui/avatar.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { matches } from "@/lib/collections.ts";
import { formatDay, formatNumber, formatPct } from "@/lib/format.ts";
import { DRIVER_STATUS, VEHICLE_STATUS } from "@/lib/status.ts";
import type { Driver, Vehicle } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/fleet")({
  head: () => ({ meta: [{ title: "Fleet and drivers | XDrive Operations" }] }),
  component: FleetPage,
});

// Reference only, UNCONFIRMED by XDrive compliance; no hours rule is enforced.
const DAILY_LIMIT = ASSUMPTIONS.dailyDrivingLimitHours.value;

function FleetPage() {
  const { data, index, anchor } = useOps();
  const [tab, setTab] = useState<"drivers" | "vehicles">("drivers");
  const [search, setSearch] = useState("");
  const onJob = data.drivers.filter((d) => d.status === "on_job").length;
  const motSoon = (v: Vehicle) => Date.parse(v.motDue) - anchor < 30 * 86_400_000;

  const driverCols: Column<Driver>[] = [
    {
      key: "name",
      header: "Driver",
      sortValue: (d) => d.name,
      cell: (d) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-8">
            <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
              {d.name.split(" ").map((p) => p[0]).join("")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="font-medium">{d.name}</span>
            <span className="text-xs text-muted-foreground">{d.company}</span>
          </div>
        </div>
      ),
    },
    { key: "vehicle", header: "Vehicle", className: "max-md:hidden", cell: (d) => {
      const v = index.vehicleById.get(d.vehicleId);
      return <div className="flex flex-col"><span className="font-mono text-xs">{v?.registration}</span><span className="text-xs text-muted-foreground">{v?.type}</span></div>;
    } },
    { key: "location", header: "Location", cell: (d) => d.location.city, className: "max-lg:hidden" },
    {
      key: "hours",
      header: "Driving hours",
      className: "w-40 max-lg:hidden",
      sortValue: (d) => d.hoursToday,
      cell: (d) => (
        <div className="space-y-1">
          <span className="text-xs tabular-nums">{d.hoursToday.toFixed(1)} / {DAILY_LIMIT}h</span>
          <ProgressBar value={(d.hoursToday / DAILY_LIMIT) * 100} barClassName={d.hoursToday >= DAILY_LIMIT * 0.9 ? "bg-xd-warning" : undefined} />
        </div>
      ),
    },
    { key: "rating", header: "Rating", align: "right", sortValue: (d) => d.rating, cell: (d) => <span className="inline-flex items-center gap-1"><Star className="size-3 fill-xd-warning text-xd-warning" />{d.rating.toFixed(1)}</span> },
    { key: "jobs", header: "Jobs (month)", align: "right", sortValue: (d) => d.jobsThisMonth, cell: (d) => d.jobsThisMonth, className: "max-sm:hidden" },
    { key: "status", header: "Status", sortValue: (d) => d.status, cell: (d) => <StatusBadge tone={DRIVER_STATUS[d.status].tone}>{DRIVER_STATUS[d.status].label}</StatusBadge> },
  ];

  const vehicleCols: Column<Vehicle>[] = [
    { key: "reg", header: "Registration", sortValue: (v) => v.registration, cell: (v) => <span className="rounded border-2 border-slate-800 bg-yellow-300 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900">{v.registration}</span> },
    { key: "type", header: "Type", sortValue: (v) => v.type, cell: (v) => <div className="flex flex-col"><span className="font-medium">{v.type}</span><span className="text-xs text-muted-foreground">{v.make}</span></div> },
    { key: "payload", header: "Payload", align: "right", sortValue: (v) => v.payloadKg, cell: (v) => `${formatNumber(v.payloadKg)} kg` },
    { key: "mileage", header: "Mileage", align: "right", sortValue: (v) => v.mileage, cell: (v) => formatNumber(v.mileage), className: "max-md:hidden" },
    { key: "driver", header: "Driver", cell: (v) => data.drivers.find((d) => d.vehicleId === v.id)?.name ?? "-", className: "max-lg:hidden" },
    { key: "mot", header: "MOT due", sortValue: (v) => v.motDue, cell: (v) => <span className={motSoon(v) ? "font-medium text-xd-danger" : undefined}>{formatDay(v.motDue)}</span> },
    { key: "status", header: "Status", sortValue: (v) => v.status, cell: (v) => <StatusBadge tone={VEHICLE_STATUS[v.status].tone}>{VEHICLE_STATUS[v.status].label}</StatusBadge> },
  ];

  const drivers = data.drivers.filter((d) => matches(search, d.name, d.company, d.location.city, index.vehicleById.get(d.vehicleId)?.registration));
  const vehicles = data.vehicles.filter((v) => matches(search, v.registration, v.type, v.make));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Resources"
        title="Fleet and Driver Management"
        description="Your company's approved drivers and vehicles, with hours, ratings and roadworthiness."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Drivers" value={formatNumber(data.drivers.length)} icon={Users} hint={`${onJob} on jobs`} />
        <KpiCard label="Utilisation" value={formatPct((onJob / data.drivers.length) * 100)} icon={UserCheck} tone="success" />
        <KpiCard label="Active vehicles" value={formatNumber(data.vehicles.filter((v) => v.status === "active").length)} icon={Truck} tone="info" hint={`of ${data.vehicles.length}`} />
        <KpiCard label="Off road / MOT due" value={`${data.vehicles.filter((v) => v.status === "maintenance").length} / ${data.vehicles.filter(motSoon).length}`} icon={Wrench} tone="warning" />
      </div>
      <Panel>
        <TableToolbar search={search} onSearch={setSearch} placeholder={tab === "drivers" ? "Name, company, city…" : "Registration, type, make…"}>
          <Tabs value={tab} onValueChange={(v) => setTab(v === "vehicles" ? "vehicles" : "drivers")}>
            <TabsList>
              <TabsTrigger value="drivers" className="cursor-pointer">Drivers</TabsTrigger>
              <TabsTrigger value="vehicles" className="cursor-pointer">Vehicles</TabsTrigger>
            </TabsList>
          </Tabs>
        </TableToolbar>
        {tab === "drivers" ? (
          <DataTable rows={drivers} columns={driverCols} rowKey={(d) => d.id} />
        ) : (
          <DataTable rows={vehicles} columns={vehicleCols} rowKey={(v) => v.id} />
        )}
      </Panel>
    </PageContainer>
  );
}

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import DataTable, { type Column } from "@/components/data-table.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { rulesFor } from "@/domain/compliance-rules.ts";
import { describeLoadAlertPrefs } from "@/domain/load-alerts.ts";
import { userIdForDriver } from "@/domain/roles.ts";
import { formatDateTime, formatDay, formatMoney } from "@/lib/format.ts";
import { COMPLIANCE_STATUS, DRIVER_STATUS, GPS_STATUS, JOB_STATUS, QUOTE_STATUS, VEHICLE_STATUS } from "@/lib/status.ts";
import type { Driver } from "@/domain/types.ts";
import { Fact, RecordList, SectionTitle } from "./-components/inspector-parts.tsx";

export const Route = createFileRoute("/_app/admin/drivers")({
  validateSearch: z.object({ id: z.string().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Drivers | XDrive Governance" }] }),
  component: DriversPage,
});

type Filter = "all" | "owner" | "employed" | "gps_issue";

function DriversPage() {
  const { data: all } = useOps();
  const { id } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const rows = all.drivers.filter((d) => (filter === "all" || (filter === "gps_issue" ? d.gps.status !== "live" : d.kind === filter)) && matches(search, d.name, d.company, d.email, d.homeBase));
  const selected = id ? all.drivers.find((d) => d.id === id) ?? null : null;

  const columns: Column<Driver>[] = [
    { key: "name", header: "Driver", sortValue: (d) => d.name, cell: (d) => <div className="flex flex-col"><span className="font-medium">{d.name}</span><span className="text-xs text-muted-foreground">{d.email}</span></div> },
    { key: "company", header: "Company", sortValue: (d) => d.company, cell: (d) => d.company, className: "max-md:hidden" },
    { key: "kind", header: "Type", cell: (d) => (d.kind === "owner" ? "Owner driver" : "Employed"), className: "max-lg:hidden" },
    { key: "status", header: "Status", cell: (d) => <StatusBadge tone={DRIVER_STATUS[d.status].tone}>{DRIVER_STATUS[d.status].label}</StatusBadge> },
    { key: "gps", header: "Position", cell: (d) => <StatusBadge tone={GPS_STATUS[d.gps.status].tone} dot={false}>{GPS_STATUS[d.gps.status].label} (simulated)</StatusBadge>, className: "max-lg:hidden" },
  ];

  return (
    <PageContainer>
      <PageHeader eyebrow="Platform governance" title="Driver Register" description="Every driver across every tenant. Driver 360 shows identity, vehicle, compliance, activity and linked records." />
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Name, company, email, base…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: all.drivers.length },
            { value: "owner", label: "Owner drivers", count: all.drivers.filter((d) => d.kind === "owner").length },
            { value: "employed", label: "Employed", count: all.drivers.filter((d) => d.kind === "employed").length },
            { value: "gps_issue", label: "Stale or no GPS", count: all.drivers.filter((d) => d.gps.status !== "live").length },
          ]}
        />
        <DataTable rows={rows} columns={columns} rowKey={(d) => d.id} onRowClick={(d) => void navigate({ search: { id: d.id }, replace: true })} />
      </Panel>
      <Sheet open={!!selected} onOpenChange={(o) => !o && void navigate({ search: {}, replace: true })}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">{selected ? <Driver360 driver={selected} key={selected.id} /> : null}</SheetContent>
      </Sheet>
    </PageContainer>
  );
}

function Driver360({ driver }: { driver: Driver }) {
  const { data: all } = useOps();
  const vehicle = all.vehicles.find((v) => v.id === driver.vehicleId);
  const user = all.users.find((u) => u.driverId === driver.id);
  const jobs = all.jobs.filter((j) => j.driverId === driver.id).sort((a, b) => b.collectionAt.localeCompare(a.collectionAt));
  const current = jobs.find((j) => ["to_collection", "at_collection", "collected", "in_transit", "at_delivery", "delayed"].includes(j.status));
  const docs = all.documents.filter((d) => d.entityId === driver.id || d.entityId === driver.vehicleId);
  const required = [...rulesFor("driver", vehicle?.type ?? null, driver.kind), ...rulesFor("vehicle", vehicle?.type ?? null, null)];
  const bids = driver.kind === "owner" ? all.quotes.filter((q) => q.carrier === driver.company) : [];
  const alerts = all.alerts.filter((a) => a.jobId !== null && jobs.some((j) => j.id === a.jobId));
  const threads = all.conversations.filter((c) => c.participants.includes(driver.name));
  const audit = all.audit.filter((a) => a.actorId === userIdForDriver(driver.id));
  const timeline = jobs.flatMap((j) => j.events.map((e) => ({ ...e, ref: j.reference }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);

  return (
    <>
      <SheetHeader className="border-b p-5">
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={DRIVER_STATUS[driver.status].tone}>{DRIVER_STATUS[driver.status].label}</StatusBadge>
          <StatusBadge tone={GPS_STATUS[driver.gps.status].tone} dot={false}>{GPS_STATUS[driver.gps.status].label} · simulated</StatusBadge>
        </div>
        <SheetTitle className="pt-2 text-lg">{driver.name}</SheetTitle>
        <SheetDescription>{driver.kind === "owner" ? "Owner driver" : "Employed driver"} · {driver.company} · base {driver.homeBase}</SheetDescription>
      </SheetHeader>
      <Tabs defaultValue="overview" className="gap-0">
        <TabsList variant="line" className="w-full justify-start overflow-x-auto rounded-none border-b px-3">
          {[["overview", "Overview"], ["identity", "Identity and access"], ["vehicle", "Vehicle and ops"], ["compliance", "Compliance"], ["activity", "Activity"], ["linked", "Linked records"]].map(([v, l]) => (
            <TabsTrigger key={v} value={v} className="flex-none cursor-pointer text-xs">{l}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="grid grid-cols-2 gap-2 p-5">
          <Fact label="Rating" value={driver.rating.toFixed(1)} />
          <Fact label="Jobs this month" value={driver.jobsThisMonth} />
          <Fact label="Hours today" value={`${driver.hoursToday.toFixed(1)} h`} />
          <Fact label="Last position" value={`${driver.location.city} · ${formatDateTime(driver.gps.updatedAt)}`} />
          <Fact label="Current job" value={current ? `${current.reference} · ${JOB_STATUS[current.status].label}` : "None"} className="col-span-2" />
        </TabsContent>
        <TabsContent value="identity" className="grid grid-cols-2 gap-2 p-5">
          <Fact label="Email" value={driver.email} />
          <Fact label="Phone" value={driver.phone} />
          <Fact label="Account" value={user ? user.status : "No login"} />
          <Fact label="Multi-factor" value={user ? (user.mfa ? "Enabled" : "Not enabled") : "-"} />
          <Fact label="Role" value={user?.role ?? "-"} />
          <Fact label="Last active" value={user ? formatDateTime(user.lastActiveAt) : "-"} />
        </TabsContent>
        <TabsContent value="vehicle" className="space-y-3 p-5">
          {vehicle ? (
            <div className="grid grid-cols-2 gap-2">
              <Fact label="Registration" value={<span className="font-mono">{vehicle.registration}</span>} />
              <Fact label="Category" value={`${vehicle.type} · ${vehicle.payloadKg.toLocaleString("en-GB")} kg`} />
              <Fact label="Operator (insurance holder)" value={vehicle.operator} />
              <Fact label="Status" value={<StatusBadge tone={VEHICLE_STATUS[vehicle.status].tone}>{VEHICLE_STATUS[vehicle.status].label}</StatusBadge>} />
              <Fact label="MOT due" value={formatDay(vehicle.motDue)} />
              <Fact label="Service due" value={formatDay(vehicle.serviceDue)} />
            </div>
          ) : <p className="text-sm text-muted-foreground">No vehicle linked.</p>}
          <SectionTitle>Preferences</SectionTitle>
          <p className="text-sm">Lanes {driver.preferences.lanes.join(", ")} · radius {driver.preferences.maxRadiusMiles} mi · notify by {driver.preferences.notifyBy.join(", ")}</p>
          <SectionTitle>Weekly availability</SectionTitle>
          <div className="flex gap-1">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <span key={i} className={driver.weekAvailability[i] ? "flex size-8 items-center justify-center rounded bg-xd-deep-green/15 text-xs font-semibold text-xd-deep-green" : "flex size-8 items-center justify-center rounded bg-muted text-xs text-muted-foreground"}>{d}</span>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="compliance" className="space-y-3 p-5">
          <SectionTitle>Required by rules ({required.length})</SectionTitle>
          <RecordList
            items={required}
            empty="No rules apply."
            render={(r) => {
              const doc = docs.find((d) => d.type === r.type);
              return (
                <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0"><span className="block truncate">{r.type}</span><span className="block truncate text-xs text-muted-foreground">{r.basis}</span></span>
                  {doc ? <StatusBadge tone={COMPLIANCE_STATUS[doc.status].tone}>{COMPLIANCE_STATUS[doc.status].label}</StatusBadge> : <StatusBadge tone={r.blocking ? "danger" : "warning"}>Missing</StatusBadge>}
                </li>
              );
            }}
          />
        </TabsContent>
        <TabsContent value="activity" className="space-y-3 p-5">
          <SectionTitle>Jobs ({jobs.length})</SectionTitle>
          <RecordList items={jobs.slice(0, 6)} empty="No jobs." render={(j) => (
            <li key={j.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="truncate"><span className="font-mono text-xs">{j.reference}</span> · {j.origin.city} → {j.destination.city}</span>
              <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>
            </li>
          )} />
          {driver.kind === "owner" ? (
            <>
              <SectionTitle>Bids ({bids.length})</SectionTitle>
              <RecordList items={bids.slice(0, 5)} empty="No bids." render={(q) => (
                <li key={q.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>{formatMoney(q.amountPence)} · {formatDateTime(q.submittedAt)}</span>
                  <StatusBadge tone={QUOTE_STATUS[q.status].tone}>{QUOTE_STATUS[q.status].label}</StatusBadge>
                </li>
              )} />
            </>
          ) : null}
          <SectionTitle>Load alerts</SectionTitle>
          <RecordList items={describeLoadAlertPrefs(driver.loadAlertPrefs)} empty="No load alert preferences." render={(line) => (
            <li key={line} className="px-3 py-2 text-sm">{line}</li>
          )} />
          <SectionTitle>Notifications ({alerts.length})</SectionTitle>
          <RecordList items={alerts.slice(0, 4)} empty="No notifications." render={(a) => <li key={a.id} className="px-3 py-2 text-sm">{a.title}</li>} />
          <SectionTitle>Timeline</SectionTitle>
          <RecordList items={timeline} empty="No events." render={(e) => (
            <li key={`${e.ref}-${e.at}-${e.label}`} className="px-3 py-2 text-xs"><span className="font-medium text-foreground">{e.label}</span> · {e.ref} · {formatDateTime(e.at)}</li>
          )} />
        </TabsContent>
        <TabsContent value="linked" className="space-y-3 p-5">
          <SectionTitle>Conversations ({threads.length})</SectionTitle>
          <RecordList items={threads} empty="No conversations." render={(c) => <li key={c.id} className="px-3 py-2 text-sm">{c.subject}</li>} />
          <SectionTitle>Audit entries ({audit.length})</SectionTitle>
          <RecordList items={audit.slice(0, 6)} empty="No audit entries for this driver." render={(a) => <li key={a.id} className="px-3 py-2 text-xs">{a.action} · {a.entity} · {formatDateTime(a.at)}</li>} />
          <p className="text-xs text-muted-foreground">Reviews: not yet available in the demo data. Shown as unavailable rather than zero.</p>
        </TabsContent>
      </Tabs>
    </>
  );
}

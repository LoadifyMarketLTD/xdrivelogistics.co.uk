import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Truck, UserX, XCircle } from "lucide-react";
import { z } from "zod";
import DataTable, { type Column } from "@/components/data-table.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import RouteCell from "@/components/route-cell.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format.ts";
import { JOB_STATUS } from "@/lib/status.ts";
import { JOB_FILTER_TEST as FILTER_TEST, type JobFilter as Filter } from "@/domain/job-filters.ts";
import { priceFor } from "@/domain/pricing.ts";
import type { Job } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/jobs")({
  validateSearch: z.object({
    job: z.string().optional().catch(undefined),
    tab: z.enum(["overview", "stops", "lifecycle", "activity"]).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "My jobs | XDrive Operations" }] }),
  component: JobsPage,
});

const FILTER_LABEL: Record<Filter, string> = { active: "Active", awaiting: "Awaiting driver", live: "On the road", completed: "Completed", cancelled: "Exceptions", all: "All" };

function JobsPage() {
  const { data, index, actor } = useOps();
  const { job: jobParam, tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("active");
  const [search, setSearch] = useState("");
  const driverName = (j: Job) => (j.driverId ? index.driverById.get(j.driverId)?.name : undefined);
  const showPrice = !["company_driver", "dispatcher", "fleet_manager"].includes(actor.role);
  const shipperView = actor.role === "customer" || actor.role === "broker";

  const rows = data.jobs.filter((j) => FILTER_TEST[filter](j) && matches(search, j.reference, j.customer, j.carrier, j.origin.city, j.destination.city, driverName(j)));
  const count = (f: Filter) => data.jobs.filter(FILTER_TEST[f]).length;
  const open = (id: string | null) => void navigate({ search: id ? { job: id } : {}, replace: true });

  const columns: Column<Job>[] = [
    { key: "ref", header: "Job", cell: (j) => <span className="font-mono text-xs font-medium">{j.reference}</span>, sortValue: (j) => j.reference },
    { key: "customer", header: "Customer", cell: (j) => <span className="font-medium">{j.customer}</span>, sortValue: (j) => j.customer, className: "max-lg:hidden" },
    { key: "route", header: "Route", cell: (j) => <RouteCell origin={j.origin} destination={j.destination} /> },
    {
      key: "carrier",
      header: "Carrier / driver",
      className: "max-xl:hidden",
      cell: (j) => (
        <div className="flex flex-col">
          <span>{j.carrier}</span>
          <span className={driverName(j) ? "text-xs text-muted-foreground" : "text-xs font-medium text-[#8A5A00]"}>{driverName(j) ?? "Driver not assigned"}</span>
        </div>
      ),
    },
    { key: "collect", header: "Collection", cell: (j) => formatDateTime(j.collectionAt), sortValue: (j) => j.collectionAt, className: "max-md:hidden" },
    ...(showPrice
      ? [{ key: "value", header: shipperView ? "Charge" : "Value", align: "right" as const, cell: (j: Job) => { const p = priceFor(j, actor); return p === null ? <span className="text-xs text-muted-foreground">Not set</span> : formatMoney(p); }, sortValue: (j: Job) => priceFor(j, actor) ?? -1 }]
      : []),
    { key: "status", header: "Status", cell: (j) => <StatusBadge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</StatusBadge>, sortValue: (j) => j.status },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Operations"
        title={actor.role === "super_admin" ? "Booking Inspector" : actor.role === "customer" || actor.role === "broker" ? "Bookings" : "My Jobs"}
        description="Every booking from award to delivery. Award and driver assignment are separate steps: open a job to assign, progress, capture POD or invoice."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Awaiting driver" value={formatNumber(count("awaiting"))} icon={UserX} tone="accent" />
        <KpiCard label="On the road" value={formatNumber(count("live"))} icon={Truck} />
        <KpiCard label="Completed" value={formatNumber(count("completed"))} icon={CheckCircle2} tone="success" />
        <KpiCard label="Failed, partial or cancelled" value={formatNumber(count("cancelled"))} icon={XCircle} tone="danger" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Job, customer, carrier, driver…"
          value={filter}
          onChange={setFilter}
          filters={(Object.keys(FILTER_LABEL) as Filter[]).map((f) => ({ value: f, label: FILTER_LABEL[f], count: count(f) }))}
        />
        <DataTable rows={rows} columns={columns} rowKey={(j) => j.id} onRowClick={(j) => open(j.id)} initialSort={{ key: "collect", dir: "asc" }} />
      </Panel>
      <JobSheet jobId={jobParam ?? null} tab={tab} onClose={() => open(null)} />
    </PageContainer>
  );
}

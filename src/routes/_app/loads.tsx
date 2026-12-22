import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FilePen, Handshake, Plus, Truck } from "lucide-react";
import { z } from "zod";
import DataTable, { type Column } from "@/components/data-table.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import RouteCell from "@/components/route-cell.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches } from "@/lib/collections.ts";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format.ts";
import { LOAD_STATUS, LOAD_VISIBILITY } from "@/lib/status.ts";
import type { Load, LoadStatus } from "@/domain/types.ts";
import LoadDetailSheet from "./-components/load-detail-sheet.tsx";
import PostLoadDialog from "./-components/post-load-dialog.tsx";

export const Route = createFileRoute("/_app/loads")({
  validateSearch: z.object({
    load: z.string().optional().catch(undefined),
    post: z.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "My loads | XDrive Operations" }] }),
  component: LoadsPage,
});

type Filter = "all" | LoadStatus;

function LoadsPage() {
  const { data, index, actor, can } = useOps();
  const { load: loadParam, post } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  // Super Admin inspects every load; everyone else manages their own postings.
  const mine = actor.role === "super_admin" ? data.loads : data.loads.filter((l) => l.postedBy === actor.party);
  const counts = countBy(mine, (l) => l.status);
  const rows = mine.filter((l) => (filter === "all" || l.status === filter) && matches(search, l.reference, l.origin.city, l.destination.city, l.customer, l.cargo));
  const selected = loadParam ? index.loadById.get(loadParam) ?? null : null;
  const pendingQuotes = (l: Load) => (index.quotesByLoadId.get(l.id) ?? []).filter((q) => q.status === "pending").length;

  const columns: Column<Load>[] = [
    { key: "ref", header: "Load", cell: (l) => <span className="font-mono text-xs font-medium">{l.reference}</span>, sortValue: (l) => l.reference },
    { key: "route", header: "Route", cell: (l) => <RouteCell origin={l.origin} destination={l.destination} /> },
    { key: "customer", header: "Customer", cell: (l) => l.customer, className: "max-lg:hidden" },
    { key: "collect", header: "Collection", cell: (l) => formatDateTime(l.collectionAt), sortValue: (l) => l.collectionAt, className: "max-xl:hidden" },
    { key: "vis", header: "Visibility", cell: (l) => <StatusBadge tone={LOAD_VISIBILITY[l.visibility].tone} dot={false}>{LOAD_VISIBILITY[l.visibility].label}</StatusBadge>, className: "max-md:hidden" },
    { key: "quotes", header: "Quotes", align: "right", cell: (l) => pendingQuotes(l) || "-", sortValue: pendingQuotes },
    { key: "budget", header: "Budget", align: "right", cell: (l) => formatMoney(l.budgetPence), sortValue: (l) => l.budgetPence },
    { key: "status", header: "Status", cell: (l) => <StatusBadge tone={LOAD_STATUS[l.status].tone}>{LOAD_STATUS[l.status].label}</StatusBadge> },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Freight exchange"
        title={actor.role === "super_admin" ? "Load Inspector" : "My Loads"}
        description="Your postings and the quotes they receive. Compare, accept and award, then a booking is created for driver assignment."
        actions={
          can("load.post") ? (
            <Button onClick={() => void navigate({ search: { post: true } })}>
              <Plus className="size-4" /> Post load
            </Button>
          ) : null
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live postings" value={formatNumber((counts.open ?? 0) + (counts.quoted ?? 0))} icon={Handshake} />
        <KpiCard label="Quotes to review" value={formatNumber(mine.reduce((n, l) => n + pendingQuotes(l), 0))} icon={Handshake} tone="accent" />
        <KpiCard label="Awarded" value={formatNumber(counts.awarded ?? 0)} icon={Truck} tone="success" to="/jobs" />
        <KpiCard label="Drafts" value={formatNumber(counts.draft ?? 0)} icon={FilePen} tone="neutral" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Reference, city, customer, cargo…"
          value={filter}
          onChange={setFilter}
          filters={[
            { value: "all", label: "All", count: mine.length },
            { value: "draft", label: "Drafts", count: counts.draft ?? 0 },
            { value: "open", label: "Published", count: counts.open ?? 0 },
            { value: "quoted", label: "Quoted", count: counts.quoted ?? 0 },
            { value: "awarded", label: "Awarded", count: counts.awarded ?? 0 },
            { value: "expired", label: "Expired", count: counts.expired ?? 0 },
          ]}
        />
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(l) => l.id}
          onRowClick={(l) => void navigate({ search: { load: l.id }, replace: true })}
          pageSize={12}
          emptyTitle="No loads to show"
          emptyDescription={can("load.post") ? "Post a load to the exchange, or change the filter." : "Try a different search or filter."}
        />
      </Panel>
      <LoadDetailSheet load={selected} onClose={() => void navigate({ search: {}, replace: true })} />
      <PostLoadDialog open={!!post} onOpenChange={(o) => void navigate({ search: o ? { post: true } : {}, replace: true })} />
    </PageContainer>
  );
}

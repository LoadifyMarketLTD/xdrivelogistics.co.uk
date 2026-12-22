'use client';
// Transferred from Hercules src/routes/_app/quotes.tsx. The TanStack route and
// useOps store are replaced by the company marketplace controller's records.
import type { ReactNode } from "react";
import { Award, ClipboardList, Clock, XCircle } from "lucide-react";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import RouteCell from "../../components/route-cell";
import StatusBadge from "../../components/status-badge";
import TableToolbar, { type FilterOption } from "../../components/table-toolbar";
import { formatNumber, formatPct } from "../../lib/format";
import type { Tone } from "../../lib/status";

export type ExchangeQuote = {
  id: string; reference: string;
  origin: { city: string; region: string }; destination: { city: string; region: string };
  postedBy: string; submittedAt: string; submittedLabel: string;
  amount: number | null; amountLabel: string;
  /** Percentage difference to the published budget, only when both share a currency. */
  budgetDelta: number | null;
  statusLabel: string; tone: Tone; statusHref: string | null;
};
export type ExchangeQuoteMetrics = { live: number; won: number; lost: number; decided: number; winRate: number | null; wonValue?: string } | null;

type Props<Tab extends string> = {
  rows: ExchangeQuote[]; metrics: ExchangeQuoteMetrics; loading: boolean; available: boolean; empty: string;
  tab: Tab; tabs: FilterOption<Tab>[]; onTab: (tab: Tab) => void;
  search: string; onSearch: (value: string) => void;
  actions: ReactNode; advanced: ReactNode;
  onOpen: (id: string) => void; rowActions: (id: string) => ReactNode; details: (id: string) => ReactNode;
};

export default function QuotesPage<Tab extends string>(p: Props<Tab>) {
  const { metrics } = p;
  const columns: Column<ExchangeQuote>[] = [
    { key: "load", header: "Load", cell: (q) => <span className="font-mono text-xs font-medium">{q.reference}</span> },
    { key: "route", header: "Route", cell: (q) => <RouteCell origin={q.origin} destination={q.destination} /> },
    { key: "poster", header: "Posted by", cell: (q) => q.postedBy, className: "max-lg:hidden" },
    { key: "submitted", header: "Submitted", cell: (q) => q.submittedLabel, sortValue: (q) => q.submittedAt, className: "max-md:hidden" },
    { key: "amount", header: "My quote", align: "right", cell: (q) => <span className="font-semibold">{q.amountLabel}</span>, sortValue: (q) => q.amount },
    {
      key: "vs",
      header: "vs budget",
      align: "right",
      className: "max-xl:hidden",
      cell: (q) => {
        const d = q.budgetDelta;
        if (d === null) return "Not supplied";
        return <span className={d > 0 ? "text-xd-danger" : "text-xd-deep-green"}>{d > 0 ? "+" : ""}{d.toFixed(0)}%</span>;
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (q) => q.statusHref ? (
        <a href={q.statusHref} className="cursor-pointer" onClick={(e) => e.stopPropagation()}>
          <StatusBadge tone={q.tone}>{q.statusLabel}</StatusBadge>
        </a>
      ) : (
        <StatusBadge tone={q.tone}>{q.statusLabel}</StatusBadge>
      ),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (q) => <div className="flex flex-wrap items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>{p.rowActions(q.id)}</div>,
    },
  ];

  return (
    <PageContainer>
      <PageHeader eyebrow="Freight exchange" title="Quotes" description="Every quote you have submitted, the work you have won, and quotes that were unsuccessful or withdrawn." actions={p.actions} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live quotes" value={metrics ? formatNumber(metrics.live) : null} icon={Clock} tone="warning" />
        <KpiCard label="Won work" value={metrics ? formatNumber(metrics.won) : null} icon={Award} tone="success" hint={metrics?.wonValue} to="/admin/won-work" />
        <KpiCard label="Win rate" value={metrics?.winRate != null ? formatPct(metrics.winRate) : null} icon={ClipboardList} hint={metrics ? (metrics.decided ? `${metrics.decided} decided` : "No decisions yet") : undefined} />
        <KpiCard label="Unsuccessful" value={metrics ? formatNumber(metrics.lost) : null} icon={XCircle} tone="neutral" />
      </div>
      <Panel>
        <TableToolbar search={p.search} onSearch={p.onSearch} placeholder="Load, city, poster…" value={p.tab} onChange={p.onTab} filters={p.tabs} />
        {p.advanced}
        {p.loading ? <p role="status" className="p-10 text-center text-sm text-muted-foreground">Loading quotes...</p> : (
          <DataTable
            rows={p.rows}
            columns={columns}
            rowKey={(q) => q.id}
            onRowClick={(q) => p.onOpen(q.id)}
            renderExpandedRow={(q) => p.details(q.id)}
            initialSort={{ key: "submitted", dir: "desc" }}
            emptyTitle={p.available ? "No quotes in this view" : "Quote data unavailable"}
            emptyDescription={p.empty}
          />
        )}
      </Panel>
    </PageContainer>
  );
}

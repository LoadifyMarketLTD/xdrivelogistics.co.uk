import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Award, ClipboardList, Clock, XCircle } from "lucide-react";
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
import { matches, sum } from "@/lib/collections.ts";
import { formatDateTime, formatMoney, formatNumber, formatPct } from "@/lib/format.ts";
import { JOB_STATUS, QUOTE_STATUS } from "@/lib/status.ts";
import type { Quote } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/quotes")({
  head: () => ({ meta: [{ title: "Quotes | XDrive Operations" }] }),
  component: QuotesPage,
});

type Tab = "submitted" | "won" | "unsuccessful" | "archived";
const TAB_TEST: Record<Tab, (q: Quote) => boolean> = {
  submitted: (q) => q.status === "pending",
  won: (q) => q.status === "accepted",
  unsuccessful: (q) => q.status === "declined",
  archived: (q) => q.status === "withdrawn",
};

function QuotesPage() {
  const { data, index, actor, run } = useOps();
  const [tab, setTab] = useState<Tab>("submitted");
  const [search, setSearch] = useState("");
  const mine = data.quotes.filter((q) => q.carrier === actor.party);
  const decided = mine.filter((q) => q.status === "accepted" || q.status === "declined");
  const won = mine.filter(TAB_TEST.won);
  const rows = mine.filter((q) => {
    const l = index.loadById.get(q.loadId);
    return TAB_TEST[tab](q) && matches(search, l?.reference, l?.origin.city, l?.destination.city, l?.postedBy);
  });

  const columns: Column<Quote>[] = [
    { key: "load", header: "Load", cell: (q) => <span className="font-mono text-xs font-medium">{index.loadById.get(q.loadId)?.reference ?? "Removed"}</span> },
    {
      key: "route",
      header: "Route",
      cell: (q) => {
        const l = index.loadById.get(q.loadId);
        return l ? <RouteCell origin={l.origin} destination={l.destination} /> : null;
      },
    },
    { key: "poster", header: "Posted by", cell: (q) => index.loadById.get(q.loadId)?.postedBy, className: "max-lg:hidden" },
    { key: "submitted", header: "Submitted", cell: (q) => formatDateTime(q.submittedAt), sortValue: (q) => q.submittedAt, className: "max-md:hidden" },
    { key: "amount", header: "My quote", align: "right", cell: (q) => <span className="font-semibold">{formatMoney(q.amountPence)}</span>, sortValue: (q) => q.amountPence },
    {
      key: "vs",
      header: "vs budget",
      align: "right",
      className: "max-xl:hidden",
      cell: (q) => {
        const l = index.loadById.get(q.loadId);
        if (!l) return "-";
        const d = ((q.amountPence - l.budgetPence) / l.budgetPence) * 100;
        return <span className={d > 0 ? "text-xd-danger" : "text-xd-deep-green"}>{d > 0 ? "+" : ""}{d.toFixed(0)}%</span>;
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (q) => {
        const job = index.jobByLoadId.get(q.loadId);
        return q.status === "accepted" && job && job.carrier === actor.party ? (
          <Link to="/jobs" search={{ job: job.id }} className="cursor-pointer" onClick={(e) => e.stopPropagation()}>
            <StatusBadge tone={JOB_STATUS[job.status].tone}>Booking: {JOB_STATUS[job.status].label}</StatusBadge>
          </Link>
        ) : (
          <StatusBadge tone={QUOTE_STATUS[q.status].tone}>{QUOTE_STATUS[q.status].label}</StatusBadge>
        );
      },
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (q) =>
        q.status === "pending" ? (
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); run({ type: "withdrawQuote", quoteId: q.id }, "Quote withdrawn"); }}>
            Withdraw
          </Button>
        ) : null,
    },
  ];

  return (
    <PageContainer>
      <PageHeader eyebrow="Freight exchange" title="Quotes" description="Every quote you have submitted, the work you have won, and quotes that were unsuccessful or withdrawn." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Live quotes" value={formatNumber(mine.filter(TAB_TEST.submitted).length)} icon={Clock} tone="warning" />
        <KpiCard label="Won work" value={formatNumber(won.length)} icon={Award} tone="success" hint={formatMoney(sum(won, (q) => q.amountPence))} />
        <KpiCard label="Win rate" value={decided.length ? formatPct((won.length / decided.length) * 100) : null} icon={ClipboardList} hint={decided.length ? `${decided.length} decided` : "No decisions yet"} />
        <KpiCard label="Unsuccessful" value={formatNumber(mine.filter(TAB_TEST.unsuccessful).length)} icon={XCircle} tone="neutral" />
      </div>
      <Panel>
        <TableToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Load, city, poster…"
          value={tab}
          onChange={setTab}
          filters={[
            { value: "submitted", label: "Submitted", count: mine.filter(TAB_TEST.submitted).length },
            { value: "won", label: "Won work", count: won.length },
            { value: "unsuccessful", label: "Unsuccessful", count: mine.filter(TAB_TEST.unsuccessful).length },
            { value: "archived", label: "Withdrawn", count: mine.filter(TAB_TEST.archived).length },
          ]}
        />
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(q) => q.id}
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle={tab === "submitted" ? "No live quotes" : "Nothing here"}
          emptyDescription={tab === "submitted" ? "Find loads on the exchange and submit a quote." : "Try another tab."}
        />
      </Panel>
    </PageContainer>
  );
}

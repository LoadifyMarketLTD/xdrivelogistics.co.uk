import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Banknote, CreditCard, FileClock, Landmark, Receipt, Send } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { z } from "zod";
import DataTable, { type Column } from "@/components/data-table.tsx";
import JobSheet from "@/components/job-sheet.tsx";
import KpiCard from "@/components/kpi-card.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import PartialDeliveryNotice from "@/components/partial-delivery-notice.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { countBy, matches, sum } from "@/lib/collections.ts";
import { pounds } from "@/lib/export-core.ts";
import { downloadDocument } from "@/lib/download.ts";
import ExportMenu from "@/components/export-menu.tsx";
import { formatCompactMoney, formatDay, formatMoney, formatMoneyExact, plural } from "@/lib/format.ts";
import { INVOICE_STATUS } from "@/lib/status.ts";
import { ASSUMPTIONS, BASIS_META } from "@/domain/assumptions.ts";
import { cn } from "@/lib/utils.ts";
import type { Invoice, InvoiceStatus } from "@/domain/types.ts";

export const Route = createFileRoute("/_app/finance")({
  validateSearch: z.object({ invoice: z.string().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Finance | XDrive Operations" }] }),
  component: FinancePage,
});

type Ledger = "sales" | "purchase";
type Filter = "all" | InvoiceStatus;
const DAY = 86_400_000;
const gross = (i: Invoice) => i.netPence + i.vatPence;
const agingConfig = { amount: { label: "Outstanding (£)", color: "var(--chart-1)" } } satisfies ChartConfig;

function FinancePage() {
  const { data, index, actor, can, run, anchor } = useOps();
  const { invoice: highlight } = Route.useSearch();
  const governance = actor.role === "super_admin";
  const sales = governance ? data.invoices : data.invoices.filter((i) => i.issuer === actor.party);
  const purchases = governance ? [] : data.invoices.filter((i) => i.customer === actor.party);
  const [ledger, setLedger] = useState<Ledger>(sales.length || !purchases.length ? "sales" : "purchase");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);

  const book = ledger === "sales" ? sales : purchases;
  const counts = countBy(book, (i) => i.status);
  const of = (s: InvoiceStatus) => book.filter((i) => i.status === s);
  const outstanding = [...of("sent"), ...of("overdue"), ...of("processing")];
  const counterparty = (i: Invoice) => (ledger === "sales" ? i.customer : i.issuer);

  const buckets = [
    { bucket: "Not due", test: (d: number) => d <= 0 },
    { bucket: "1–15 days", test: (d: number) => d > 0 && d <= 15 },
    { bucket: "16–30 days", test: (d: number) => d > 15 && d <= 30 },
    { bucket: "30+ days", test: (d: number) => d > 30 },
  ].map((b) => ({ bucket: b.bucket, amount: Math.round(sum(outstanding.filter((i) => b.test((anchor - Date.parse(i.dueAt)) / DAY)), gross) / 100) }));

  const rows = book.filter((i) => (filter === "all" || i.status === filter) && matches(search, i.number, counterparty(i), index.jobById.get(i.jobId)?.reference));

  // Costs: what the broker paid carriers on jobs it re-sold (purchase ledger).
  const revenue = sum(sales.filter((i) => i.status !== "credited"), (i) => i.netPence);
  const costs = sum(purchases.filter((i) => i.status !== "credited"), (i) => i.netPence);
  const vatOut = sum(sales.filter((i) => i.status !== "credited"), (i) => i.vatPence);
  const vatIn = sum(purchases.filter((i) => i.status !== "credited"), (i) => i.vatPence);

  const actions = (i: Invoice) => {
    if (ledger === "sales" && can("invoice.manage")) {
      if (i.status === "ready") return <Button size="sm" variant="commercial" onClick={() => run({ type: "sendInvoice", id: i.id }, `${i.number} sent (no email was sent)`)}><Send className="size-3.5" /> Send</Button>;
      if (i.status === "sent" || i.status === "overdue" || i.status === "processing")
        return (
          <span className="flex gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => run({ type: "markInvoicePaid", id: i.id }, `${i.number} reconciled as paid`)}>Reconcile paid</Button>
            {i.status !== "processing" ? <Button size="sm" variant="ghost" onClick={() => run({ type: "creditInvoice", id: i.id }, `Credit note raised against ${i.number}`)}>Credit</Button> : null}
          </span>
        );
    }
    if (ledger === "purchase" && can("invoice.pay") && (i.status === "sent" || i.status === "overdue"))
      return (
        <span className="flex gap-1.5">
          {!i.approvedAt ? (
            <Button size="sm" variant="positive" onClick={() => run({ type: "approveInvoice", id: i.id }, `${i.number} approved for payment`)}>Approve</Button>
          ) : (
            <Button size="sm" variant="commercial" onClick={() => run({ type: "payInvoice", id: i.id }, `Payment for ${i.number} simulated. No money moved.`)}><CreditCard className="size-3.5" /> Pay</Button>
          )}
          {!i.extended ? <Button size="sm" variant="ghost" onClick={() => run({ type: "extendInvoice", id: i.id }, `${i.number} due date extended by ${ASSUMPTIONS.paymentExtensionDays.value} days`)}>+{ASSUMPTIONS.paymentExtensionDays.value} days</Button> : null}
        </span>
      );
    return null;
  };

  const columns: Column<Invoice>[] = [
    { key: "number", header: "Invoice", sortValue: (i) => i.number, cell: (i) => <span className="font-mono text-xs font-medium">{i.number}</span> },
    {
      key: "party",
      header: ledger === "sales" ? "Customer" : "Supplier",
      sortValue: counterparty,
      cell: (i) => (
        <button type="button" className="flex cursor-pointer flex-col text-left" onClick={() => setJobId(i.jobId)}>
          <span className="font-medium">{counterparty(i)}</span>
          <span className="text-xs text-primary hover:underline">{index.jobById.get(i.jobId)?.reference}</span>
        </button>
      ),
    },
    { key: "issued", header: "Issued", sortValue: (i) => i.issuedAt, cell: (i) => formatDay(i.issuedAt), className: "max-md:hidden" },
    { key: "due", header: "Due", sortValue: (i) => i.dueAt, cell: (i) => <span className={i.status === "overdue" ? "font-medium text-xd-danger" : undefined}>{formatDay(i.dueAt)}</span> },
    { key: "net", header: "Net", align: "right", sortValue: (i) => i.netPence, cell: (i) => formatMoneyExact(i.netPence), className: "max-lg:hidden" },
    { key: "vat", header: "VAT", align: "right", sortValue: (i) => i.vatPence, cell: (i) => formatMoneyExact(i.vatPence), className: "max-xl:hidden" },
    { key: "gross", header: "Total", align: "right", sortValue: gross, cell: (i) => <span className={cn("font-medium", i.status === "credited" && "line-through opacity-60")}>{formatMoneyExact(gross(i))}</span> },
    { key: "status", header: "Status", sortValue: (i) => i.status, cell: (i) => (
      <span className="flex flex-wrap gap-1">
        <StatusBadge tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</StatusBadge>
        {i.partial ? <StatusBadge tone="warning">Partial delivery · R2 rule</StatusBadge> : null}
        {(i.status === "sent" || i.status === "overdue") ? <StatusBadge tone={i.approvedAt ? "success" : "neutral"} dot={false}>{i.approvedAt ? "Approved" : "Awaiting approval"}</StatusBadge> : null}
      </span>
    ) },
    { key: "action", header: "", align: "right", cell: (i) => <div onClick={(e) => e.stopPropagation()}>{actions(i)}</div> },
  ];

  const exportData = () => ({
    filename: `xdrive-${ledger}-ledger-demo`,
    title: `${ledger === "sales" ? "Sales" : "Purchase"} ledger · ${actor.party}`,
    header: ["Invoice", ledger === "sales" ? "Customer" : "Supplier", "Job", "Issued", "Due", "Net GBP", "VAT GBP", "Total GBP", "VAT treatment", "Status", "Buyer approved", "Partial delivery (R2 rule, not XDrive authority)", "Paid"],
    // Money as numbers (pounds, 2dp) so spreadsheets can total them.
    rows: rows.map((i) => [i.number, counterparty(i), index.jobById.get(i.jobId)?.reference, i.issuedAt.slice(0, 10), i.dueAt.slice(0, 10), pounds(i.netPence), pounds(i.vatPence), pounds(gross(i)), i.taxCode, INVOICE_STATUS[i.status].label, i.approvedAt?.slice(0, 10) ?? "", i.partial ? "Yes" : "No", i.paidAt?.slice(0, 10) ?? ""]),
  });

  const statement = () => {
    const parties = [...new Set(outstanding.map(counterparty))];
    void downloadDocument(`statement-${ledger}-demo.pdf`, `${ledger === "sales" ? "Customer" : "Supplier"} statement · ${actor.party}`, [
      { heading: "Summary", rows: [["Ledger", ledger === "sales" ? "Sales (receivable)" : "Purchase (payable)"], ["Open invoices", String(outstanding.length)], ["Outstanding", formatMoneyExact(sum(outstanding, gross))]] },
      ...parties.map((p) => ({ heading: p, rows: outstanding.filter((i) => counterparty(i) === p).map((i): [string, string] => [`${i.number} · due ${formatDay(i.dueAt)}`, formatMoneyExact(gross(i))]) })),
    ]);
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Finance and Invoicing"
        description="Invoices follow full or partial delivery with captured POD on every completed drop, once per issuer per job. The buyer approves an invoice before paying it. Payment terms come from the booking. No real payment is ever taken."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={statement} disabled={outstanding.length === 0}>Statement</Button>
            <ExportMenu table={exportData} disabled={rows.length === 0} />
          </div>
        }
        toolbar={
          !governance && purchases.length > 0 ? (
            <div className="flex rounded-lg bg-muted p-0.5">
              {(["sales", "purchase"] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLedger(l)} className={cn("cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium", ledger === l ? "bg-card shadow-sm" : "text-muted-foreground")}>
                  {l === "sales" ? `Sales invoices (${sales.length})` : `Purchase invoices (${purchases.length})`}
                </button>
              ))}
            </div>
          ) : null
        }
      />
      {rows.some((i) => i.partial) ? <PartialDeliveryNotice /> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label={ledger === "sales" ? "Ready to send" : "Awaiting supplier"} value={formatMoney(sum(of("ready"), gross))} icon={Receipt} tone="info" hint={`${plural(counts.ready ?? 0, "invoice")}`} />
        <KpiCard label={ledger === "sales" ? "Receivable" : "Payable"} value={formatCompactMoney(sum(outstanding, gross))} icon={FileClock} hint={`${outstanding.length} open`} />
        <KpiCard label="Overdue" value={formatMoney(sum(of("overdue"), gross))} icon={AlertTriangle} tone="danger" hint={`${plural(counts.overdue ?? 0, "invoice")}`} />
        <KpiCard label={ledger === "sales" ? "Collected" : "Paid"} value={formatCompactMoney(sum(of("paid"), gross))} icon={Banknote} tone="success" />
        <KpiCard label="Net VAT position" value={formatMoneyExact(vatOut - vatIn)} icon={Landmark} tone="accent" hint="Output less input VAT" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel>
          <TableToolbar
            search={search}
            onSearch={setSearch}
            placeholder="Invoice, company, job…"
            value={filter}
            onChange={setFilter}
            filters={[
              { value: "all", label: "All", count: book.length },
              ...(Object.keys(INVOICE_STATUS) as InvoiceStatus[]).filter((s) => counts[s]).map((s) => ({ value: s, label: INVOICE_STATUS[s].label, count: counts[s] ?? 0 })),
            ]}
          />
          <DataTable
            rows={highlight ? [...rows].sort((a, b) => Number(b.id === highlight) - Number(a.id === highlight)) : rows}
            columns={columns}
            rowKey={(i) => i.id}
            initialSort={highlight ? null : { key: "due", dir: "asc" }}
            {...(book.length === 0
              ? { emptyTitle: `No ${ledger === "sales" ? "sales" : "purchase"} invoices yet`, emptyDescription: "Invoices appear here once a delivered job with captured POD is invoiced." }
              : {})}
          />
        </Panel>
        <div className="space-y-4">
          <Panel title="Ageing" description="Open invoices, days past due" bodyClassName="p-4">
            <ChartContainer config={agingConfig} className="h-[200px] w-full">
              <BarChart data={buckets} margin={{ left: 4, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="bucket" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} tickFormatter={(v: number) => formatCompactMoney(v * 100)} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="amount" fill="var(--color-amount)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </Panel>
          {purchases.length > 0 && sales.length > 0 ? (
            <Panel title="Profitability" bodyClassName="space-y-2 p-4 text-sm">
              <Row label="Revenue (net)" value={formatMoneyExact(revenue)} />
              <Row label="Carrier costs (net)" value={formatMoneyExact(costs)} />
              <Row label="Gross margin" value={formatMoneyExact(revenue - costs)} strong />
            </Panel>
          ) : null}
          <Panel title="Payment rails" description="Readiness only" bodyClassName="space-y-2 p-4 text-xs">
            <Rail name="Stripe Checkout (card)" note="Not connected. In XDrive main, checkout runs on Stripe Connect from buyer to carrier, with £0 platform fee." />
            <Rail name="Pay by Bank" note={`${BASIS_META[ASSUMPTIONS.payByBankRoute.basis].label}: offered through Stripe Checkout. XDrive main sets no payment method list, so enabling Pay by Bank in the Stripe dashboard is enough. No code path needed.`} />
            <Rail name="Xero / Sage export" note="CSV export available now; direct sync not configured." />
          </Panel>
        </div>
      </div>
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between", strong && "border-t pt-2 font-semibold")}>
      <span className={strong ? undefined : "text-muted-foreground"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function Rail({ name, note }: { name: string; note: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{name}</span>
        <StatusBadge tone="neutral">Not connected</StatusBadge>
      </div>
      <p className="pt-1 text-muted-foreground">{note}</p>
    </div>
  );
}

"use client";
import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Banknote, FileClock, Landmark, Receipt } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import DataTable, { type Column } from "../../components/data-table";
import ExportMenu from "../../components/export-menu";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Button } from "../../components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../../components/ui/chart";
import { formatCompactMoney, formatDay, plural } from "../../lib/format";
import type { Tone } from "../../lib/status";
import { cn } from "../../lib/utils";
import { AGING_BUCKET_LABELS } from "../../../../../../../lib/finance/accounts";
import { filterLedger, ledgerMetrics, ledgerRows, type LedgerDirection, type LedgerFilter, type LedgerInvoice } from "../../../finance-ledger-model";

const LIFECYCLE: Record<LedgerInvoice["lifecycle"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "info" },
  awaiting_payment: { label: "Awaiting payment", tone: "primary" },
  overdue: { label: "Overdue", tone: "danger" },
  paid: { label: "Paid", tone: "success" },
  archive: { label: "Archived", tone: "neutral" },
};
const agingConfig = { amount: { label: "Outstanding", color: "var(--chart-1)" } } satisfies ChartConfig;

/** A null amount or unknown currency is never shown as zero. */
const cash = (value: number | null, currency: string | null): string | null => {
  if (value === null || !currency || !Number.isFinite(value)) return null;
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value);
  } catch {
    return null;
  }
};
const day = (value: string | null) => (value && Number.isFinite(Date.parse(value)) ? formatDay(value) : "Not set");
const isoDay = (value: string | null) => value?.slice(0, 10) ?? "";

export type FinancePageProps<T extends LedgerInvoice> = {
  invoices: T[];
  role: "carrier" | "broker" | "customer";
  available: boolean;
  loading: boolean;
  readyCount: number | null;
  /** Recorded readiness of each payment rail; null while unknown. */
  rails: Array<{ name: string; note: string; state: "ready" | "not_configured" | "unknown" }>;
  onOpen: (invoice: T) => void;
  onReady?: () => void;
  onStatements: () => void;
  views?: ReactNode;
  notice?: ReactNode;
};

/** The original 4179 five-KPI row and register/ageing column geometry.
 * Commercial routes pass only real, authorized content through these slots. */
export function FinanceKpiGrid({children}:{children:ReactNode}) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{children}</div>;
}
export function FinanceRegisterLayout({register,sidebar}:{register:ReactNode;sidebar:ReactNode}) {
  return <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">{register}<div className="space-y-4">{sidebar}</div></div>;
}

export function FinanceAgeingPanel({rows,currency,description="Open invoices, days past due"}:{rows:Array<{bucket:string;amount:number|null}>|null;currency:string|null;description?:string}){return (<Panel title="Ageing" description={description} bodyClassName="p-4">
            {rows!==null && rows.every((a) => a.amount !== null) ? (
              <ChartContainer config={agingConfig} className="h-[200px] w-full">
                <BarChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="bucket" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} tickFormatter={(v: number) => (currency === "GBP" ? formatCompactMoney(v * 100) : String(v))} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="amount" fill="var(--color-amount)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ChartContainer>
            ) : (
              <p className="p-6 text-center text-sm text-muted-foreground">Ageing is unavailable.</p>
            )}
          </Panel>);}

export default function FinancePage<T extends LedgerInvoice>({ invoices, role, available, loading, readyCount, rails, onOpen, onReady, onStatements, views, notice }: FinancePageProps<T>) {
  const sales = useMemo(() => (available ? ledgerRows(invoices, "receivable") : []), [available, invoices]);
  const purchases = useMemo(() => (available ? ledgerRows(invoices, "payable") : []), [available, invoices]);
  const [chosen, setChosen] = useState<LedgerDirection | null>(null);
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [search, setSearch] = useState("");

  const ledger: LedgerDirection = chosen ?? (role === "customer" || (sales.length === 0 && purchases.length > 0) ? "payable" : "receivable");
  const isSales = ledger === "receivable";
  const book = isSales ? sales : purchases;
  const m = ledgerMetrics(book, available);
  const rows = filterLedger(book, filter, search);
  const count = (f: LedgerFilter) => filterLedger(book, f, "").length;

  // Profitability needs one shared currency across both ledgers.
  const active = [...sales, ...purchases].filter((i) => i.lifecycle !== "archive" && i.lifecycle !== "draft");
  const single = new Set(active.map((i) => i.currency.toUpperCase())).size === 1 && active.every((i) => Number.isFinite(i.net)) ? active[0].currency.toUpperCase() : null;
  const net = (direction: LedgerDirection) => active.filter((i) => i.direction === direction).reduce((total, i) => total + i.net, 0);

  const columns: Column<T>[] = [
    { key: "number", header: "Invoice", sortValue: (i) => i.invoiceNumber, cell: (i) => <span className="font-mono text-xs font-medium">{i.invoiceNumber}</span> },
    {
      key: "party",
      header: isSales ? "Customer" : "Supplier",
      sortValue: (i) => i.counterpartyName,
      cell: (i) => (
        <span className="flex flex-col text-left">
          <span className="font-medium">{i.counterpartyName}</span>
          <span className="text-xs text-muted-foreground">{i.jobId ? `XDL-${i.jobId.slice(0, 8).toUpperCase()}` : "No job linked"}</span>
        </span>
      ),
    },
    { key: "issued", header: "Issued", sortValue: (i) => i.invoiceDate, cell: (i) => day(i.invoiceDate), className: "max-md:hidden" },
    { key: "due", header: "Due", sortValue: (i) => i.dueDate, cell: (i) => <span className={i.lifecycle === "overdue" ? "font-medium text-xd-danger" : undefined}>{day(i.dueDate)}</span> },
    { key: "net", header: "Net", align: "right", sortValue: (i) => i.net, cell: (i) => cash(i.net, i.currency) ?? "Unavailable", className: "max-lg:hidden" },
    { key: "vat", header: "VAT", align: "right", sortValue: (i) => i.vat, cell: (i) => cash(i.vat, i.currency) ?? "Unavailable", className: "max-xl:hidden" },
    { key: "gross", header: "Total", align: "right", sortValue: (i) => i.gross, cell: (i) => <span className="font-medium">{cash(i.gross, i.currency) ?? "Unavailable"}</span> },
    { key: "outstanding", header: "Outstanding", align: "right", sortValue: (i) => i.outstandingAmount, cell: (i) => cash(i.outstandingAmount, i.currency) ?? "Unavailable", className: "max-lg:hidden" },
    { key: "status", header: "Status", sortValue: (i) => i.lifecycle, cell: (i) => <StatusBadge tone={LIFECYCLE[i.lifecycle].tone}>{LIFECYCLE[i.lifecycle].label}</StatusBadge> },
    // Sending, approving and paying stay on the invoice itself, behind XDrive's authorised workflows.
    { key: "action", header: "", align: "right", cell: (i) => <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onOpen(i); }}>Open</Button> },
  ];

  const exportData = () => ({
    filename: `xdrive-${isSales ? "sales" : "purchase"}-ledger`,
    title: `${isSales ? "Sales" : "Purchase"} ledger`,
    header: ["Invoice", isSales ? "Customer" : "Supplier", "Job", "Issued", "Due", "Currency", "Net", "VAT", "Total", "Paid", "Outstanding", "Ageing", "Status"],
    rows: rows.map((i) => [i.invoiceNumber, i.counterpartyName, i.jobId ?? "", isoDay(i.invoiceDate), isoDay(i.dueDate), i.currency, i.net, i.vat, i.gross, i.paidAmount, i.outstandingAmount, AGING_BUCKET_LABELS[i.agingBucket], LIFECYCLE[i.lifecycle].label]),
  });

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Finance and Invoicing"
        description="Your company's recorded XDrive invoices, balances and settlement. Open an invoice to send, approve, pay or dispute it."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onStatements} disabled={!available}>Statement</Button>
            <ExportMenu ariaLabel="Export ledger" table={exportData} disabled={rows.length === 0} />
            {onReady ? <Button variant="commercial" onClick={onReady}>Create invoice</Button> : null}
          </div>
        }
        toolbar={
          <>
            {role !== "customer" ? (
              <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Ledger">
                {(["receivable", "payable"] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={ledger === l} onClick={() => { setChosen(l); setFilter("all"); }} className={cn("cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium", ledger === l ? "bg-card shadow-sm" : "text-muted-foreground")}>
                    {l === "receivable" ? "Sales invoices" : "Purchase invoices"}
                    {available ? ` (${(l === "receivable" ? sales : purchases).length})` : ""}
                  </button>
                ))}
              </div>
            ) : null}
            {views}
          </>
        }
      />
      {notice}
      <FinanceKpiGrid>
        <KpiCard label={isSales ? "Ready to invoice" : "Draft invoices"} value={isSales ? (available && readyCount !== null ? String(readyCount) : null) : m.draftCount === null ? null : String(m.draftCount)} icon={Receipt} tone="info" hint={isSales ? "Completed jobs" : "Not yet issued"} />
        <KpiCard label={isSales ? "Receivable" : "Payable"} value={cash(m.outstanding, m.currency)} icon={FileClock} hint={m.openCount === null ? undefined : `${m.openCount} open`} />
        <KpiCard label="Overdue" value={cash(m.overdue, m.currency)} icon={AlertTriangle} tone="danger" hint={m.overdueCount === null ? undefined : plural(m.overdueCount, "invoice")} />
        <KpiCard label={isSales ? "Collected" : "Paid"} value={cash(m.paid, m.currency)} icon={Banknote} tone="success" hint="Settled invoices" />
        <KpiCard label="Net VAT position" value={null} icon={Landmark} tone="accent" hint="No VAT return period set" />
      </FinanceKpiGrid>
      {available && !m.currency ? <p role="status" className="text-sm text-muted-foreground">Invoices use more than one currency, so combined totals are withheld. Each invoice keeps its own currency.</p> : null}
      <FinanceRegisterLayout register={<Panel>
          <TableToolbar
            search={search}
            onSearch={setSearch}
            placeholder="Invoice, company, job…"
            value={filter}
            onChange={setFilter}
            filters={[
              { value: "all" as LedgerFilter, label: "All", count: available ? book.length : undefined },
              ...(Object.keys(LIFECYCLE) as LedgerInvoice["lifecycle"][]).filter((s) => count(s) > 0).map((s) => ({ value: s as LedgerFilter, label: LIFECYCLE[s].label, count: count(s) })),
            ]}
          />
          <DataTable
            key={ledger}
            rows={rows}
            columns={columns}
            rowKey={(i) => i.id}
            onRowClick={onOpen}
            initialSort={{ key: "due", dir: "asc" }}
            {...(!available
              ? { emptyTitle: loading ? "Loading invoices" : "Invoices unavailable", emptyDescription: loading ? "Reading your company ledger." : "The ledger could not be read. No balances are assumed." }
              : book.length === 0
                ? { emptyTitle: `No ${isSales ? "sales" : "purchase"} invoices yet`, emptyDescription: "Invoices appear here once a delivered job with captured POD is invoiced." }
                : {})}
          />
        </Panel>} sidebar={<>
          <FinanceAgeingPanel rows={m.aging.map(a=>({bucket:AGING_BUCKET_LABELS[a.bucket],amount:a.amount}))} currency={m.currency} />
          {sales.length > 0 && purchases.length > 0 && single ? (
            <Panel title="Profitability" description="Issued invoices, net of VAT" bodyClassName="space-y-2 p-4 text-sm">
              <Row label="Revenue (net)" value={cash(net("receivable"), single)} />
              <Row label="Carrier costs (net)" value={cash(net("payable"), single)} />
              <Row label="Gross margin" value={cash(net("receivable") - net("payable"), single)} strong />
            </Panel>
          ) : null}
          <Panel title="Payment rails" description="Current platform configuration" bodyClassName="space-y-2 p-4 text-xs">
            {rails.map((rail) => (
              <Rail key={rail.name} {...rail} />
            ))}
          </Panel>
        </>} />
    </PageContainer>
  );
}

function Row({ label, value, strong }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between", strong && "border-t pt-2 font-semibold")}>
      <span className={strong ? undefined : "text-muted-foreground"}>{label}</span>
      <span className="tabular-nums">{value ?? "Unavailable"}</span>
    </div>
  );
}

const RAIL_STATE = {
  ready: { label: "Configured", tone: "success" },
  not_configured: { label: "Not connected", tone: "neutral" },
  unknown: { label: "Not checked", tone: "warning" },
} as const;

function Rail({ name, note, state }: { name: string; note: string; state: keyof typeof RAIL_STATE }) {
  return (
    <div className="rounded-lg border p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{name}</span>
        <StatusBadge tone={RAIL_STATE[state].tone}>{RAIL_STATE[state].label}</StatusBadge>
      </div>
      <p className="pt-1 text-muted-foreground">{note}</p>
    </div>
  );
}

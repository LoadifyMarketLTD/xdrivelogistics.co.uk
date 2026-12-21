'use client';
import type { ReactNode } from "react";
import { BarChart3, Clock, Handshake, PoundSterling, Truck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import RevenueChart from "../../components/charts/revenue-chart";
import DataTable, { type Column } from "../../components/data-table";
import KpiCard from "../../components/kpi-card";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import ProgressBar from "../../components/progress-bar";
import StatusBadge from "../../components/status-badge";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../../components/ui/chart";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../../components/ui/empty";
import type { AnalyticsData, LaneStat } from "../../adapters/analytics-ops";
import { formatCompactMoney, formatDay, formatMoney, formatMoneyExact, formatNumber, formatPct, plural } from "../../lib/format";



const WEEKS = 4;
const volumeConfig = {
  jobs: { label: "Jobs completed", color: "var(--chart-1)" },
  loads: { label: "Loads posted", color: "var(--chart-2)" },
} satisfies ChartConfig;
const perfConfig = {
  onTime: { label: "On-time %", color: "var(--chart-2)" },
  win: { label: "Quote win %", color: "var(--chart-4)" },
} satisfies ChartConfig;

const SCOPE: Record<string, string> = {
  carrier: "jobs your company carried",
  customer: "shipments your company booked",
  broker: "jobs your company booked for its customers",
  platform: "every booking on the network",
};

export default function AnalyticsPage({ a, party, reportsLink }: { a: AnalyticsData; party: string; reportsLink: ReactNode }) {
  const t = a.totals;
  const money = (p: number | null) => (p === null ? null : formatCompactMoney(p));
  const pct = (n: number | null) => (n === null ? null : formatPct(n));
  const series = a.weeks.map((w) => ({ week: formatDay(w.week), jobs: w.jobs, loads: w.loadsPosted, onTime: w.onTimePct === null ? null : Number(w.onTimePct.toFixed(1)), win: w.quoteWinPct === null ? null : Number(w.quoteWinPct.toFixed(1)) }));
  const topValue = Math.max(1, ...a.counterparties.map((c) => c.valuePence ?? c.jobs));
  const bids = a.perspective === "carrier" || a.perspective === "platform";

  const laneCols: Column<LaneStat>[] = [
    { key: "lane", header: "Lane", cell: (l) => <span className="font-medium">{l.lane}</span>, sortValue: (l) => l.lane },
    { key: "jobs", header: "Jobs", align: "right", cell: (l) => l.jobs, sortValue: (l) => l.jobs },
    ...(a.showMoney
      ? ([
          { key: "rev", header: a.valueLabel, align: "right", cell: (l) => (l.valuePence === null ? "-" : formatMoney(l.valuePence)), sortValue: (l) => l.valuePence ?? 0 },
          { key: "rate", header: "Avg £/mile (est.)", align: "right", cell: (l) => (l.avgRatePerMilePence === null ? "-" : formatMoneyExact(l.avgRatePerMilePence)), sortValue: (l) => l.avgRatePerMilePence ?? 0 },
        ] satisfies Column<LaneStat>[])
      : []),
    { key: "otd", header: "On-time", align: "right", cell: (l) => (l.onTimePct === null ? "-" : <span className={l.onTimePct < 92 ? "text-[#8A5A00]" : "text-xd-deep-green"}>{formatPct(l.onTimePct)}</span>), sortValue: (l) => l.onTimePct ?? -1 },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business intelligence"
        title="Performance Analytics"
        actions={reportsLink}
        meta={<StatusBadge tone="neutral" dot={false}>Last {WEEKS} weeks · {party}</StatusBadge>}
        description={`Calculated only from ${SCOPE[a.perspective]}. Verified XDrive company records; ${a.showMoney ? "values are net of VAT" : "prices are hidden for this role"}.`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={a.valueLabel} value={a.showMoney ? money(t.valuePence) : null} icon={PoundSterling} hint={a.showMoney ? (t.unpricedJobs ? `${plural(t.unpricedJobs, "job")} without a verified accepted agreement` : "Completed work") : "Not visible to this role"} />
        <KpiCard label="Jobs completed" value={formatNumber(t.jobs)} icon={Truck} tone="info" hint="Completed execution bookings" />
        <KpiCard label="On-time drops" value={pct(t.onTimePct)} icon={Clock} tone="success" hint="Verified completion within the booked window" />
        {bids ? (
          <KpiCard label="Quote win rate" value={pct(t.quoteWinPct)} icon={Handshake} tone="primary" hint="Of decided quotes" />
        ) : (
          <KpiCard label="Loads posted" value={t.loadsPosted===null?null:formatNumber(t.loadsPosted)} icon={Handshake} tone="primary" hint="Published, not drafts" />
        )}
      </div>

      {t.jobs === 0 ? (
        <Panel>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><BarChart3 /></EmptyMedia>
              <EmptyTitle>No completed work in this period</EmptyTitle>
              <EmptyDescription>Figures appear once your jobs are delivered. Nothing is estimated or borrowed from the network.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            {a.showMoney ? (
              <Panel title={a.valueLabel} description="Weekly, by collection date" bodyClassName="p-4">
                {a.weeks.every(w=>w.valuePence!==null)?<RevenueChart weeks={a.weeks.map(w=>({week:w.week,valuePence:w.valuePence!}))} label={a.valueLabel} className="h-[260px] w-full" />:<p className="text-sm text-muted-foreground">Verified accepted commercial agreements unavailable or incomplete.</p>}
              </Panel>
            ) : null}
            <Panel title="Volume" description={a.perspective === "carrier" ? "Jobs completed and loads you posted" : "Jobs completed against loads posted"} bodyClassName="p-4">
              <ChartContainer config={volumeConfig} className="h-[260px] w-full">
                <BarChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={36} fontSize={11} allowDecimals={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="loads" fill="var(--color-loads)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="jobs" fill="var(--color-jobs)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </Panel>
            <Panel title="Service levels" description={bids ? "On-time drops and quote win rate" : "On-time drops"} bodyClassName="p-4">
              <ChartContainer config={perfConfig} className="h-[260px] w-full">
                <LineChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={36} fontSize={11} domain={[0, 100]} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Line dataKey="onTime" type="monotone" stroke="var(--color-onTime)" strokeWidth={2} connectNulls dot />
                  {bids ? <Line dataKey="win" type="monotone" stroke="var(--color-win)" strokeWidth={2} connectNulls dot /> : null}
                </LineChart>
              </ChartContainer>
            </Panel>
            <Panel title="Vehicle mix" description="Completed jobs by vehicle category" bodyClassName="space-y-3 p-4">
              {a.vehicleMix.map((m) => (
                <div key={m.type} className="space-y-1.5">
                  <div className="flex justify-between gap-2 text-sm">
                    <span>{m.type}</span>
                    <span className="font-medium tabular-nums">{plural(m.jobs, "job")}{m.valuePence !== null ? ` · ${formatMoney(m.valuePence)}` : ""}</span>
                  </div>
                  <ProgressBar value={(m.jobs / Math.max(1, t.jobs)) * 100} className="h-2" />
                </div>
              ))}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
            <Panel title="Lane performance" description="Your completed lanes by volume">
              <DataTable rows={a.lanes} columns={laneCols} rowKey={(l) => l.lane} initialSort={{ key: "jobs", dir: "desc" }} dense pageSize={8} />
            </Panel>
            <Panel title={a.counterpartyLabel} description={a.showMoney ? a.valueLabel : "By completed jobs"} bodyClassName="space-y-4 p-4">
              {a.counterparties.map((c) => (
                <div key={c.name} className="space-y-1.5">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 font-medium tabular-nums">{c.valuePence !== null ? formatMoney(c.valuePence) : plural(c.jobs, "job")}</span>
                  </div>
                  <ProgressBar value={((c.valuePence ?? c.jobs) / topValue) * 100} className="h-2" />
                </div>
              ))}
            </Panel>
          </div>
        </>
      )}
    </PageContainer>
  );
}

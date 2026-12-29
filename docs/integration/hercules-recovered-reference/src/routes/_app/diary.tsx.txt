import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import JobSheet from "@/components/job-sheet.tsx";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { findConflicts } from "@/domain/diary.ts";
import { TERMINAL_JOB_STATUSES } from "@/domain/lifecycle.ts";
import ExportMenu from "@/components/export-menu.tsx";
import { formatDay, formatDayLong, formatTime, toDayKey, plural } from "@/lib/format.ts";
import { JOB_STATUS, type Tone } from "@/lib/status.ts";
import { cn } from "@/lib/utils.ts";
import type { Job } from "@/domain/types.ts";

const VIEWS = ["day", "week", "month"] as const;
type View = (typeof VIEWS)[number];

export const Route = createFileRoute("/_app/diary")({
  validateSearch: z.object({ view: z.enum(VIEWS).optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Diary | XDrive Operations" }] }),
  component: DiaryPage,
});

const DAY = 86_400_000;
const TONE_BG: Record<Tone, string> = {
  primary: "border-l-xd-royal bg-xd-royal/10",
  success: "border-l-xd-light-green bg-xd-deep-green/10",
  danger: "border-l-xd-danger bg-xd-danger/10",
  warning: "border-l-xd-warning bg-xd-warning/10",
  info: "border-l-xd-teal bg-xd-teal/10",
  neutral: "border-l-slate-400 bg-slate-50",
  accent: "border-l-xd-gold bg-xd-gold/10",
};
type StatusFilter = "all" | "unassigned" | "live" | "done" | "conflicts";

function DiaryPage() {
  const { data, index, anchor } = useOps();
  const { view = "week" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [offset, setOffset] = useState(0);
  const [jobId, setJobId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [driver, setDriver] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");

  const conflicts = useMemo(() => findConflicts(data.jobs), [data.jobs]);
  const driverName = (j: Job) => (j.driverId ? index.driverById.get(j.driverId)?.name : undefined);
  const jobs = data.jobs.filter((j) => {
    if (j.status === "cancelled") return false;
    if (driver !== "all" && j.driverId !== driver) return false;
    if (status === "unassigned" && j.driverId !== null) return false;
    if (status === "live" && !["to_collection", "at_collection", "collected", "in_transit", "at_delivery", "delayed"].includes(j.status)) return false;
    if (status === "done" && !TERMINAL_JOB_STATUSES.includes(j.status)) return false;
    if (status === "conflicts" && !conflicts.has(j.id)) return false;
    return matches(search, j.reference, j.customer, j.origin.city, j.destination.city, driverName(j));
  });
  const byDay = new Map<string, Job[]>();
  for (const j of jobs) {
    const k = toDayKey(j.collectionAt);
    byDay.set(k, [...(byDay.get(k) ?? []), j]);
  }
  for (const list of byDay.values()) list.sort((a, b) => a.collectionAt.localeCompare(b.collectionAt));

  // Range for the current view. Weeks start on Monday (UK convention).
  const today = new Date(anchor);
  const todayKey = toDayKey(today.toISOString());
  const dow = (today.getUTCDay() + 6) % 7;
  let days: string[];
  let label: string;
  if (view === "day") {
    days = [new Date(anchor + offset * DAY).toISOString()];
    label = formatDayLong(days[0]);
  } else if (view === "week") {
    const start = anchor - dow * DAY + offset * 7 * DAY;
    days = Array.from({ length: 7 }, (_, i) => new Date(start + i * DAY).toISOString());
    label = `${formatDay(days[0])} – ${formatDay(days[6])}`;
  } else {
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1, 12));
    const lead = (first.getUTCDay() + 6) % 7;
    const start = first.getTime() - lead * DAY;
    days = Array.from({ length: 42 }, (_, i) => new Date(start + i * DAY).toISOString());
    label = first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" });
  }
  const visible = days.flatMap((d) => byDay.get(toDayKey(d)) ?? []);
  const visibleConflicts = visible.filter((j) => conflicts.has(j.id)).length;
  const month = view === "month" ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 15)).getUTCMonth() : -1;

  const exportData = () => ({
    filename: `xdrive-diary-${view}-demo`,
    title: `Transport diary (${view} view)`,
    header: ["Job", "Collection", "Delivery", "From", "To", "Customer", "Driver", "Vehicle", "Status", "Conflict"],
    rows: visible.map((j) => [j.reference, j.collectionAt, j.deliveryAt, j.origin.city, j.destination.city, j.customer, driverName(j) ?? "Unassigned", j.vehicleId ? index.vehicleById.get(j.vehicleId)?.registration : "", JOB_STATUS[j.status].label, conflicts.get(j.id) ?? ""]),
  });

  const card = (j: Job, compact = false) => (
    <button
      key={j.id}
      type="button"
      onClick={() => setJobId(j.id)}
      className={cn("w-full cursor-pointer rounded-md border-l-[3px] px-2 py-1.5 text-left transition-shadow hover:shadow-sm", TONE_BG[JOB_STATUS[j.status].tone], conflicts.has(j.id) && "ring-2 ring-xd-danger")}
      title={conflicts.get(j.id)}
    >
      <p className="flex justify-between gap-1 text-[11px] text-muted-foreground">
        <span className="tabular-nums">{formatTime(j.collectionAt)}{compact ? "" : `–${formatTime(j.deliveryAt)}`}</span>
        {conflicts.has(j.id) ? <AlertTriangle className="size-3 text-xd-danger" /> : <span className="truncate">{j.vehicleId ? index.vehicleById.get(j.vehicleId)?.registration : ""}</span>}
      </p>
      <p className="truncate text-xs font-medium">{j.origin.city} → {j.destination.city}</p>
      {!compact ? <p className={cn("truncate text-[11px]", driverName(j) ? "text-muted-foreground" : "font-medium text-[#8A5A00]")}>{driverName(j) ?? "Driver not assigned"}</p> : null}
    </button>
  );

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Operations"
        title="Diary"
        meta={
          <>
            <StatusBadge tone="neutral" dot={false}>{plural(visible.length, "booking")}</StatusBadge>
            {visibleConflicts ? <StatusBadge tone="danger">{visibleConflicts} in conflict</StatusBadge> : null}
          </>
        }
        description="Collections and deliveries by day, week or month. Overlapping bookings for the same driver or vehicle are flagged."
        actions={
          <ExportMenu table={exportData} disabled={visible.length === 0} />
        }
        toolbar={
          <>
            <div className="flex rounded-lg bg-muted p-0.5">
              {VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setOffset(0);
                    void navigate({ search: { view: v }, replace: true });
                  }}
                  className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium capitalize", view === v ? "bg-card shadow-sm" : "text-muted-foreground")}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => setOffset(offset - 1)} aria-label={`Previous ${view}`}><ChevronLeft className="size-4" /></Button>
              <Button variant="secondary" size="sm" onClick={() => setOffset(0)}>Today</Button>
              <Button variant="ghost" size="icon-sm" onClick={() => setOffset(offset + 1)} aria-label={`Next ${view}`}><ChevronRight className="size-4" /></Button>
              <span className="pl-2 text-sm font-semibold">{label}</span>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-1 sm:justify-end">
              <NativeSelect size="sm" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                <NativeSelectOption value="all">All bookings</NativeSelectOption>
                <NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>
                <NativeSelectOption value="live">On the road</NativeSelectOption>
                <NativeSelectOption value="done">Delivered</NativeSelectOption>
                <NativeSelectOption value="conflicts">Conflicts ({conflicts.size})</NativeSelectOption>
              </NativeSelect>
              {data.drivers.length > 1 ? (
                <NativeSelect size="sm" aria-label="Driver" value={driver} onChange={(e) => setDriver(e.target.value)}>
                  <NativeSelectOption value="all">All drivers</NativeSelectOption>
                  {data.drivers.map((d) => <NativeSelectOption key={d.id} value={d.id}>{d.name}</NativeSelectOption>)}
                </NativeSelect>
              ) : null}
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search job, city, customer…" className="h-8 w-full sm:w-56" />
            </div>
          </>
        }
      />

      {view === "day" ? (
        <Panel bodyClassName="divide-y">
          {visible.length === 0 ? <p className="p-10 text-center text-sm text-muted-foreground">No bookings on this day.</p> : null}
          {visible.map((j) => (
            <div key={j.id} className="grid gap-3 p-3 sm:grid-cols-[110px_1fr]">
              <div className="text-sm">
                <p className="font-semibold tabular-nums">{formatTime(j.collectionAt)}</p>
                <p className="text-xs text-muted-foreground">to {formatTime(j.deliveryAt)}</p>
              </div>
              <div className="space-y-1">
                {card(j)}
                {conflicts.has(j.id) ? <p className="text-xs font-medium text-xd-danger">{conflicts.get(j.id)}</p> : null}
              </div>
            </div>
          ))}
        </Panel>
      ) : view === "week" ? (
        <Panel bodyClassName="overflow-x-auto">
          <div className="grid min-w-[980px] grid-cols-7 divide-x">
            {days.map((d) => {
              const key = toDayKey(d);
              const list = byDay.get(key) ?? [];
              const isToday = key === todayKey;
              return (
                <div key={key} className="flex min-h-[540px] flex-col">
                  <div className={cn("border-b px-3 py-2.5", isToday && "bg-accent")}>
                    <p className={cn("text-sm font-semibold", isToday && "text-primary")}>{formatDayLong(d)}</p>
                    <p className="text-xs text-muted-foreground">{plural(list.length, "booking")}</p>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-2">
                    {list.map((j) => card(j))}
                    {list.length === 0 ? <p className="pt-6 text-center text-xs text-muted-foreground">Nothing booked</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : (
        <Panel bodyClassName="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-7 border-b bg-muted/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          <div className="grid min-w-[760px] grid-cols-7">
            {days.map((d) => {
              const key = toDayKey(d);
              const list = byDay.get(key) ?? [];
              const inMonth = new Date(d).getUTCMonth() === month;
              return (
                <div key={key} className={cn("min-h-28 space-y-1 border-r border-b p-1.5", !inMonth && "bg-muted/30 opacity-60")}>
                  <p className={cn("text-xs font-semibold", key === todayKey && "text-primary")}>{Number(key.slice(-2))}</p>
                  {list.slice(0, 3).map((j) => card(j, true))}
                  {list.length > 3 ? (
                    <button type="button" className="cursor-pointer text-[11px] font-medium text-primary hover:underline" onClick={() => { setOffset(Math.round((Date.parse(d) - anchor) / DAY)); void navigate({ search: { view: "day" }, replace: true }); }}>
                      +{list.length - 3} more
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      <JobSheet jobId={jobId} onClose={() => setJobId(null)} />
    </PageContainer>
  );
}

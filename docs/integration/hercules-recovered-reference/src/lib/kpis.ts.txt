import type { OpsData } from "@/domain/types.ts";
import { sum } from "@/lib/collections.ts";
import { TERMINAL_JOB_STATUSES } from "@/domain/lifecycle.ts";
import { LIVE_JOB_STATUSES } from "@/lib/status.ts";

/** Headline operational figures over a (tenant-scoped) dataset. */
export function computeKpis(data: OpsData) {
  const live = data.jobs.filter((j) => LIVE_JOB_STATUSES.includes(j.status));
  const delayed = live.filter((j) => j.status === "delayed");
  // Only fully delivered, evidenced jobs count as delivered.
  const delivered = data.jobs.filter((j) => j.status === "delivered");
  const upcoming = data.jobs.filter((j) => ["awaiting_driver", "assigned", "accepted"].includes(j.status));
  const active = data.jobs.filter((j) => !TERMINAL_JOB_STATUSES.includes(j.status));
  const openLoads = data.loads.filter((l) => l.status === "open" || l.status === "quoted");
  const pendingQuotes = data.quotes.filter((q) => q.status === "pending");
  const available = data.drivers.filter((d) => d.status === "available");
  const activeVehicles = data.vehicles.filter((v) => v.status === "active");
  const receivable = data.invoices.filter((i) => i.status === "sent" || i.status === "overdue" || i.status === "processing");
  const overdue = data.invoices.filter((i) => i.status === "overdue");
  const podIssues = data.pods.filter((p) => p.status !== "captured");
  const onJob = data.drivers.filter((d) => d.status === "on_job").length;

  return {
    live,
    delayed,
    delivered,
    upcoming,
    active,
    openLoads,
    pendingQuotes,
    available,
    activeVehicles,
    receivablePence: sum(receivable, (i) => i.netPence + i.vatPence),
    overduePence: sum(overdue, (i) => i.netPence + i.vatPence),
    overdue,
    podIssues,
    /** Null when the scope has no drivers: unavailable, not a verified zero. */
    fleetUtilisationPct: data.drivers.length ? (onJob / data.drivers.length) * 100 : null,
  };
}

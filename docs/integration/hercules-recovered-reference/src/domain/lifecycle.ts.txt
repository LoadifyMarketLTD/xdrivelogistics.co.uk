import type { Role } from "./roles.ts";
import type { Invoice, Job, JobEvent, JobEventKind, JobStatus, Load, ProofOfDelivery, Quote, Stop } from "./types.ts";

/**
 * Job-level transitions an operator may push directly. Delivery is NOT here:
 * each delivery stop is resolved on its own (arrive, complete, fail, skip) and
 * the job outcome is derived from those stop outcomes plus POD evidence.
 */
export const JOB_FLOW: Record<JobStatus, JobStatus[]> = {
  // The carrier responds through respondToOffer; the buyer may still cancel.
  offer_pending: ["cancelled"],
  awaiting_driver: ["cancelled"],
  assigned: ["cancelled"],
  accepted: ["to_collection", "cancelled"],
  to_collection: ["at_collection", "cancelled"],
  at_collection: ["collected", "failed_collection"],
  collected: ["in_transit"],
  in_transit: ["delayed"],
  delayed: [],
  at_delivery: [],
  pod_pending: [],
  delivered: [],
  partially_delivered: [],
  failed_collection: [],
  failed_delivery: [],
  cancelled: [],
};

export const TERMINAL_JOB_STATUSES: JobStatus[] = ["delivered", "partially_delivered", "failed_collection", "failed_delivery", "cancelled"];

/** Statuses in which delivery stops are being worked. */
export const DELIVERY_PHASE: JobStatus[] = ["in_transit", "delayed", "at_delivery"];

/** Transitions that need a written reason. */
export const REASON_REQUIRED: JobStatus[] = ["failed_collection", "cancelled"];

/** Labels for the primary action that moves a job into each state. */
export const TRANSITION_LABEL: Partial<Record<JobStatus, string>> = {
  to_collection: "On my way to collection",
  at_collection: "Arrived at collection",
  collected: "Loaded",
  in_transit: "On my way to delivery",
  at_delivery: "Arrived at delivery",
  pod_pending: "All drops completed",
  delivered: "Delivered",
  partially_delivered: "Partially delivered",
  delayed: "Report delay",
  failed_collection: "Failed collection",
  failed_delivery: "Failed delivery",
  cancelled: "Cancel job",
};

export const EXCEPTION_TARGETS: JobStatus[] = ["delayed", "failed_collection", "failed_delivery", "cancelled"];

export function canTransition(from: JobStatus, to: JobStatus) {
  return JOB_FLOW[from].includes(to);
}

const RESOLVED_STOP: Stop["status"][] = ["completed", "failed", "skipped", "cancelled"];
export const isResolvedStop = (s: Stop) => RESOLVED_STOP.includes(s.status);

export const deliveryStops = (job: Job) => job.stops.filter((s) => s.kind === "delivery");

/** The next delivery stop in sequence that has no outcome yet. */
export function nextDeliveryStop(job: Job): Stop | undefined {
  return deliveryStops(job).find((s) => !isResolvedStop(s));
}

/** The single next step on the current drop: arrive, then complete (or fail/skip with a reason). */
export function nextStopStep(job: Job): { stop: Stop; step: "arrive" | "complete" } | null {
  if (!DELIVERY_PHASE.includes(job.status)) return null;
  const stop = nextDeliveryStop(job);
  if (!stop) return null;
  return { stop, step: stop.status === "arrived" ? "complete" : "arrive" };
}

/**
 * Job outcome once every delivery stop is resolved. A failed, skipped or
 * cancelled stop is never treated as delivered, and "delivered" additionally
 * requires POD evidence on every completed stop.
 */
export function deriveOutcome(job: Job, pods: ProofOfDelivery[]): JobStatus {
  const drops = deliveryStops(job);
  if (drops.some((s) => !isResolvedStop(s))) return job.status;
  const completed = drops.filter((s) => s.status === "completed");
  if (completed.length === 0) return "failed_delivery";
  if (completed.length < drops.length) return "partially_delivered";
  const evidenced = completed.every((s) => pods.some((p) => p.stopId === s.id && p.status !== "awaiting"));
  return evidenced ? "delivered" : "pod_pending";
}

/** Share of delivery stops resolved, for map position and progress bars. */
export function progressFor(status: JobStatus, job: Job): number {
  switch (status) {
    case "offer_pending":
    case "awaiting_driver":
    case "assigned":
    case "accepted":
    case "to_collection":
    case "at_collection":
    case "failed_collection":
    case "cancelled":
      return 0;
    case "collected":
      return Math.max(job.progress, 0.05);
    default: {
      const drops = deliveryStops(job);
      const done = drops.filter(isResolvedStop).length;
      if (TERMINAL_JOB_STATUSES.includes(status) || status === "pod_pending") return 1;
      return drops.length ? Math.max(0.15, done / drops.length) : job.progress;
    }
  }
}

export type StageState = "done" | "current" | "todo" | "exception" | "not_recorded";
export type StageEvidence = "recorded" | "demo_generated" | "record" | null;
export type LifecycleStage = { key: string; label: string; state: StageState; at?: string; evidence: StageEvidence };

type Raw = { key: string; label: string; at?: string; evidence: StageEvidence; failed?: boolean };

function fromEvents(events: JobEvent[], kinds: JobEventKind[]): { at?: string; evidence: StageEvidence } {
  const e = events.find((x) => kinds.includes(x.kind));
  return e ? { at: e.at, evidence: e.source } : { evidence: null };
}

/**
 * The commercial and operational lifecycle of one booking. A stage is shown
 * as done only when evidence exists: a job event (recorded or generated demo
 * history, labelled as such) or the stage's own record (load, quote, POD,
 * invoice). Earlier stages without evidence show "not recorded".
 */
export function lifecycleStages({
  job,
  load,
  quotes,
  pods,
  invoices,
}: {
  job: Job;
  load: Load | undefined;
  quotes: Quote[];
  pods: ProofOfDelivery[];
  invoices: Invoice[];
}): LifecycleStage[] {
  const ev = (...kinds: JobEventKind[]) => fromEvents(job.events, kinds);
  const accepted = quotes.find((q) => q.status === "accepted");
  const completedStops = deliveryStops(job).filter((s) => s.status === "completed");
  const stopPods = completedStops.map((s) => pods.find((p) => p.stopId === s.id));
  const podsDone = completedStops.length > 0 && stopPods.every((p) => p && p.status !== "awaiting");
  const invoice = invoices.find((i) => i.status !== "credited");
  const outcome = ["delivered", "partially_delivered", "failed_delivery"].includes(job.status) || job.status === "pod_pending";
  const outcomeLabel = job.status === "partially_delivered" ? "Partially delivered" : job.status === "failed_delivery" ? "Delivery failed" : "Delivered";

  const raw: Raw[] = [
    { key: "created", label: "Load created", at: load?.postedAt, evidence: load ? "record" : null },
    { key: "published", label: "Published", at: load && load.status !== "draft" ? load.postedAt : undefined, evidence: load && load.status !== "draft" ? "record" : null },
    { key: "quoted", label: "Quote submitted", at: accepted?.submittedAt, evidence: accepted ? "record" : null },
    { key: "accepted", label: "Quote accepted", ...ev("quote_accepted") },
    { key: "awarded", label: "Awarded", ...ev("awarded") },
    { key: "booking", label: "Booking created", ...ev("booking_created") },
    { key: "carrier_ok", label: "Carrier accepted", ...ev("offer_accepted") },
    { key: "assigned", label: "Driver assigned", ...ev("driver_assigned") },
    { key: "driver_ok", label: "Driver accepted", ...ev("driver_accepted") },
    { key: "to_collection", label: "On my way to collection", ...ev("to_collection") },
    { key: "at_collection", label: "Arrived at collection", ...ev("at_collection") },
    { key: "loaded", label: "Loaded", ...ev("collected"), failed: job.status === "failed_collection" },
    { key: "to_delivery", label: "On my way to delivery", ...ev("in_transit") },
    { key: "at_delivery", label: "Arrived at delivery", ...ev("stop_arrived") },
    {
      key: "delivered",
      label: outcomeLabel,
      ...(outcome ? ev("job_outcome") : { evidence: null }),
      failed: job.status === "partially_delivered" || job.status === "failed_delivery",
    },
    { key: "pod", label: "Proof of delivery completed", evidence: podsDone ? (stopPods.every((p) => p?.source === "recorded") ? "recorded" : "demo_generated") : null },
    { key: "invoice", label: "Invoice created", at: invoice?.issuedAt, evidence: invoice ? "record" : null },
    { key: "approved", label: "Invoice approved by buyer", at: invoice?.approvedAt ?? undefined, evidence: invoice?.approvedAt ? "record" : null },
    { key: "processing", label: "Payment processing", evidence: invoice && (invoice.status === "processing" || invoice.status === "paid") ? "record" : null },
    { key: "paid", label: "Paid", at: invoice?.paidAt ?? undefined, evidence: invoice?.status === "paid" ? "record" : null },
  ];

  const lastEvidenced = raw.reduce((m, s, i) => (s.evidence ? i : m), -1);
  const stopped = ["cancelled", "failed_collection", "failed_delivery", "partially_delivered"].includes(job.status);
  return raw.map((s, i): LifecycleStage => {
    const base = { key: s.key, label: s.label, at: s.at, evidence: s.evidence };
    if (s.failed && s.evidence !== null) return { ...base, state: "exception" };
    if (s.failed && job.status === "failed_collection") return { ...base, state: "exception" };
    if (s.evidence) return { ...base, state: "done" };
    if (i < lastEvidenced) return { ...base, state: "not_recorded" };
    if (i === lastEvidenced + 1) return { ...base, state: stopped ? "exception" : "current" };
    return { ...base, state: "todo" };
  });
}

/** The permission a job transition needs. */
export function transitionPermission(to: JobStatus) {
  return to === "cancelled" ? "job.cancel" : "job.progress";
}

/** Roles that see the commercial price fields of a job. */
export const COMMERCIAL_ROLES: Role[] = ["company_admin", "owner_driver", "broker", "customer", "super_admin"];

import type { Job, JobStatus } from "./types.ts";

/** Live jobs are on the road or heading to collection right now. */
export const LIVE_STATUSES: JobStatus[] = ["to_collection", "at_collection", "collected", "in_transit", "at_delivery", "delayed"];

const UPCOMING: JobStatus[] = ["offer_pending", "awaiting_driver", "assigned", "accepted"];

export type JobFilter = "active" | "awaiting" | "live" | "completed" | "cancelled" | "all";

/**
 * Job list groupings. "completed" means fully delivered with POD on every
 * completed drop; POD outstanding is still open work (D1).
 */
export const JOB_FILTER_TEST: Record<JobFilter, (j: Job) => boolean> = {
  active: (j) => UPCOMING.includes(j.status) || LIVE_STATUSES.includes(j.status) || j.status === "pod_pending",
  awaiting: (j) => j.status === "offer_pending" || j.status === "awaiting_driver" || j.status === "assigned",
  live: (j) => LIVE_STATUSES.includes(j.status),
  completed: (j) => j.status === "delivered",
  cancelled: (j) => ["cancelled", "failed_collection", "failed_delivery", "partially_delivered"].includes(j.status),
  all: () => true,
};

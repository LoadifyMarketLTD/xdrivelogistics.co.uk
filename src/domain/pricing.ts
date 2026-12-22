import type { Actor } from "./roles.ts";
import type { Job } from "./types.ts";

/**
 * The price a persona sees on a job: the shipper's charge for the customer
 * and for a broker reselling the job, the carrier price for everyone else.
 * Null means "not set yet" (a brokered charge awaiting entry), never zero.
 */
export function priceFor(job: Job, actor: Actor): number | null {
  const shipperSide = actor.role === "customer" || (actor.role === "broker" && job.bookedBy === actor.party && job.customer !== actor.party);
  return shipperSide ? job.chargePence : job.valuePence;
}

/** Broker gross margin on one job, only when the broker has entered a charge. */
export function brokerMargin(job: Job): number | null {
  return job.chargePence === null ? null : job.chargePence - job.valuePence;
}

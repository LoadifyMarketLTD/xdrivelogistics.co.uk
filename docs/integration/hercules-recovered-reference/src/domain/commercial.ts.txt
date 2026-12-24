import { ASSUMPTIONS } from "./assumptions.ts";
import { PLATFORM_PARTY } from "./roles.ts";
import type { BuyerRiskMode, Invoice, Job, OpsData, PaymentTermDays } from "./types.ts";

/**
 * Commercial rules shared by the store and the screens. Pure functions only.
 * Sources: XDrive main buyer risk controls (migration 20260926181245), payment
 * terms and the invoice approval gate in app/api/payments/jobs/checkout.
 */

const DAY = 86_400_000;
const CLOSED_JOB: Job["status"][] = ["delivered", "partially_delivered", "failed_collection", "failed_delivery", "cancelled"];
const OPEN_LOAD = ["open", "quoted", "awarded"];
const UNSETTLED: Invoice["status"][] = ["ready", "sent", "processing", "overdue"];

export const invoiceGross = (i: Invoice) => i.netPence + i.vatPence;

export type BuyerRisk = {
  mode: BuyerRiskMode;
  /** Why the mode applies, in plain language. */
  basis: "platform" | "override" | "payment_history" | "new_buyer";
  activeCommitments: number;
  exposurePence: number;
  limits: { activeCommitments: number; exposurePence: number } | null;
};

/**
 * A buyer with no paid invoice is new and restricted; a buyer with at least one
 * paid invoice is cleared. A Super Admin override (with a reason) wins. The
 * platform owner company is always cleared.
 */
export function buyerRisk(data: OpsData, party: string): BuyerRisk {
  const company = data.companies.find((c) => c.name === party);
  const jobs = data.jobs.filter((j) => j.bookedBy === party && !CLOSED_JOB.includes(j.status));
  const loadsWithoutJob = data.loads.filter((l) => l.postedBy === party && OPEN_LOAD.includes(l.status) && !jobs.some((j) => j.loadId === l.id));
  const activeCommitments = jobs.length + loadsWithoutJob.length;
  const unpaid = data.invoices.filter((i) => i.customer === party && UNSETTLED.includes(i.status));
  const invoicedJobs = new Set(unpaid.map((i) => i.jobId));
  const exposurePence =
    unpaid.reduce((s, i) => s + invoiceGross(i), 0) +
    jobs.filter((j) => !invoicedJobs.has(j.id)).reduce((s, j) => s + j.valuePence, 0) +
    loadsWithoutJob.reduce((s, l) => s + l.budgetPence, 0);
  const base = { activeCommitments, exposurePence };
  if (party === PLATFORM_PARTY) return { ...base, mode: "cleared", basis: "platform", limits: null };
  const override = company?.riskOverride;
  const mode: BuyerRiskMode = override?.mode ?? (data.invoices.some((i) => i.customer === party && i.status === "paid") ? "cleared" : "restricted");
  const basis = override ? "override" : mode === "cleared" ? "payment_history" : "new_buyer";
  return { ...base, mode, basis, limits: mode === "restricted" ? ASSUMPTIONS.buyerRiskNewLimits.value : null };
}

/**
 * Whether the buyer may add one more commitment worth `addPence`. `replacing`
 * is the value of an open load the commitment replaces (award converts a load
 * into a booking, so the load's budget leaves the exposure).
 */
export function buyerRiskBlock(data: OpsData, party: string, addPence: number, opts: { newCommitment: boolean; replacingPence?: number }): string | null {
  const r = buyerRisk(data, party);
  if (r.mode === "blocked") return "This company is blocked from booking transport. Contact XDrive support.";
  if (!r.limits) return null;
  const commitments = r.activeCommitments + (opts.newCommitment ? 1 : 0);
  if (commitments > r.limits.activeCommitments) return `New buyers can hold at most ${r.limits.activeCommitments} active bookings until their first invoice is paid.`;
  const exposure = r.exposurePence - (opts.replacingPence ?? 0) + addPence;
  if (exposure > r.limits.exposurePence) return `New buyers can commit at most £${(r.limits.exposurePence / 100).toLocaleString("en-GB")} until their first invoice is paid.`;
  return null;
}

export const isPaymentTerm = (n: number): n is PaymentTermDays => (ASSUMPTIONS.paymentTermOptions.value as number[]).includes(n);

export const paymentTermLabel = (days: PaymentTermDays) => (days === 0 ? "Pay now" : `${days} days`);

/** Due date from the booking's terms. Pay now is due on the day of issue. */
export const dueDateFor = (issuedAt: string, days: PaymentTermDays) => new Date(Date.parse(issuedAt) + days * DAY).toISOString();

/** Why an invoice cannot be paid yet, or null when it can. */
export function paymentBlock(inv: Invoice): string | null {
  if (inv.status !== "sent" && inv.status !== "overdue") return "This invoice is not awaiting payment.";
  if (!inv.approvedAt) return "Approve the invoice before paying it.";
  return null;
}

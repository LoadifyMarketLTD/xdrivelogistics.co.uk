import { ASSUMPTIONS, vatFor } from "./assumptions.ts";
import { bookingFromLoad, eventActor, makeEvent, SYSTEM_ACTOR, type EventActor } from "./booking.ts";
import { buyerRiskBlock, dueDateFor, isPaymentTerm, paymentBlock } from "./commercial.ts";
import {
  canTransition,
  DELIVERY_PHASE,
  deriveOutcome,
  isResolvedStop,
  nextDeliveryStop,
  progressFor,
  REASON_REQUIRED,
  TRANSITION_LABEL,
  transitionPermission,
} from "./lifecycle.ts";
import { can, PLATFORM_PARTY, ROLES, type Actor, type Permission } from "./roles.ts";
import { validateLoadAlertPrefs } from "./load-alerts.ts";
import type {
  AuditEntry,
  BuyerRiskMode,
  EvidenceItem,
  JobEventKind,
  PodLocation,
  PodStatus,
  ProofOfDelivery,
  ComplianceStatus,
  Conversation,
  ConversationKind,
  Invoice,
  Job,
  JobStatus,
  Load,
  LoadAlertPreferences,
  OpsData,
  PodException,
  Quote,
  Stop,
  UserStatus,
  VerificationStatus,
} from "./types.ts";

/** Every state change carries the acting persona so guards can check it. */
export type OpsCommand =
  | { type: "acknowledgeAlert"; id: string }
  | { type: "acknowledgeAll" }
  | { type: "postLoad"; load: Load }
  | { type: "publishDraft"; loadId: string }
  | { type: "submitQuote"; loadId: string; amountPence: number; note: string }
  | { type: "withdrawQuote"; quoteId: string }
  | { type: "acceptQuote"; quoteId: string }
  | { type: "declineQuote"; quoteId: string }
  | { type: "respondToOffer"; jobId: string; accept: boolean; reason?: string }
  | { type: "addCollectionPhoto"; jobId: string; photo: EvidenceItem }
  | { type: "approveInvoice"; id: string }
  | { type: "extendInvoice"; id: string }
  | { type: "setBuyerRisk"; companyId: string; mode: BuyerRiskMode | null; reason: string }
  | { type: "assignDriver"; jobId: string; driverId: string }
  | { type: "respondToJob"; jobId: string; accept: boolean }
  | { type: "setJobStatus"; jobId: string; status: JobStatus; note?: string }
  | { type: "arriveStop"; jobId: string; stopId: string }
  | { type: "completeStop"; jobId: string; stopId: string }
  | { type: "failStop"; jobId: string; stopId: string; reason: string }
  | { type: "skipStop"; jobId: string; stopId: string; reason: string }
  | { type: "setCharge"; jobId: string; chargePence: number }
  | {
      type: "capturePod";
      podId: string;
      recipientName: string;
      exception: PodException;
      note: string;
      signature: EvidenceItem | null;
      photos: EvidenceItem[];
      geo: PodLocation;
    }
  | { type: "resolvePod"; id: string }
  | { type: "createInvoice"; jobId: string }
  | { type: "sendInvoice"; id: string }
  | { type: "payInvoice"; id: string }
  | { type: "markInvoicePaid"; id: string }
  | { type: "creditInvoice"; id: string }
  | { type: "reviewDocument"; id: string; approve: boolean; reason?: string }
  | { type: "resubmitDocument"; id: string; expiresAt: string }
  | { type: "toggleAvailability"; driverId: string; day: number }
  | { type: "saveLoadAlertPrefs"; driverId: string; prefs: LoadAlertPreferences }
  | { type: "sendMessage"; conversationId: string; body: string; open?: { kind: ConversationKind; refId: string | null; subject: string; participants: string[] } }
  | { type: "markRead"; conversationId: string }
  | { type: "setCompanyVerification"; companyId: string; status: VerificationStatus; reason?: string }
  | { type: "setUserStatus"; userId: string; status: UserStatus };

/** The signed-in account behind an action (Hercules Auth here, Supabase Auth in production). */
export type AuthIdentity = { userId: string; email: string };

export type OpsAction = OpsCommand & { actor: Actor; at: string; auth?: AuthIdentity | null };

/** How a persona appears in messages and unread markers (company or driver name). */
export function actorIdentity(actor: Actor, data: OpsData) {
  if (actor.role === "company_driver") return data.drivers.find((d) => d.id === actor.driverId)?.name ?? "Driver";
  return actor.party;
}

export const conversationIdFor = (kind: ConversationKind, refId: string | null) => `conv_${kind}_${refId ?? "none"}`;

type Ctx = { state: OpsData; actor: Actor; at: string; by: EventActor };
type Result = { ok: true; state: OpsData; summary: string; entity: string } | { ok: false; reason: string };

const deny = (reason: string): Result => ({ ok: false, reason });
const need = (actor: Actor, p: Permission): string | null =>
  can(actor.role, p) ? null : `${ROLES[actor.role].label} accounts cannot perform this action.`;

const replaceById = <T extends { id: string }>(items: T[], id: string, patch: (item: T) => T) =>
  items.map((i) => (i.id === id ? patch(i) : i));

function jobScopeError(actor: Actor, job: Job, allowBooker = false): string | null {
  if (actor.role === "super_admin") return null;
  if (actor.driverId && job.driverId === actor.driverId && actor.role === "company_driver") return null;
  if (job.carrier === actor.party) return null;
  if (allowBooker && (job.bookedBy === actor.party || job.customer === actor.party)) return null;
  return "This booking belongs to another company.";
}

/**
 * Reference allocation through the ReferenceAllocator contract's formats.
 * In this reducer it is synchronous max+1 over the in-memory set, which is
 * only safe in a single session; production allocates on the server.
 */
const nextRef = (prefix: string, width: number, floor: number, refs: string[]) =>
  `${prefix}${String(Math.max(floor, ...refs.map((r) => Number(r.replace(/\D/g, "")) || 0)) + 1).padStart(width, "0")}`;
const nextLoadRef = (state: OpsData) => nextRef("XD-L", 5, 48000, state.loads.map((l) => l.reference));
const nextJobRef = (state: OpsData) => nextRef("XD-J", 5, 30000, state.jobs.map((j) => j.reference));
const nextInvoiceNumber = (state: OpsData) => nextRef("INV-", 4, 7800, state.invoices.map((i) => i.number));

function event(job: Job, ctx: Ctx, kind: JobEventKind, label: string, detail: string, stopId?: string, by: EventActor = ctx.by): Job {
  return { ...job, events: [...job.events, makeEvent(ctx.at, kind, label, detail, by, "recorded", stopId)] };
}

const STATUS_EVENT: Partial<Record<JobStatus, JobEventKind>> = {
  to_collection: "to_collection",
  at_collection: "at_collection",
  collected: "collected",
  failed_collection: "failed_collection",
  in_transit: "in_transit",
  delayed: "delayed",
  cancelled: "cancelled",
};

/** Job-level transitions touch only the collection stop, or close open stops on cancel. */
function applyStatus(job: Job, to: JobStatus, ctx: Ctx, note: string | undefined): Job {
  const reason = note?.trim() || null;
  const stops = job.stops.map((s): Stop => {
    if (s.kind === "collection" && to === "at_collection") return { ...s, status: "arrived", outcomeAt: ctx.at };
    if (s.kind === "collection" && to === "collected") return { ...s, status: "completed", outcomeAt: ctx.at };
    if (s.kind === "collection" && to === "failed_collection") return { ...s, status: "failed", outcomeAt: ctx.at, outcomeReason: reason };
    // A failed collection or cancellation leaves no stop silently pending.
    if ((to === "failed_collection" || to === "cancelled") && !isResolvedStop(s)) return { ...s, status: "cancelled", outcomeAt: ctx.at, outcomeReason: reason };
    return s;
  });
  const updated: Job = { ...job, status: to, stops };
  return event({ ...updated, progress: progressFor(to, updated) }, ctx, STATUS_EVENT[to] ?? "job_outcome", TRANSITION_LABEL[to] ?? "Status updated", note || "Status updated");
}

/** After a stop outcome: either keep delivering or settle the job outcome. */
function settleJob(job: Job, pods: ProofOfDelivery[], ctx: Ctx): Job {
  if (nextDeliveryStop(job)) {
    // More drops to work: back on the road to the next one.
    return { ...job, status: "in_transit", progress: progressFor("in_transit", job) };
  }
  const outcome = deriveOutcome(job, pods);
  const settled: Job = { ...job, status: outcome, progress: progressFor(outcome, job) };
  return event(settled, ctx, "job_outcome", TRANSITION_LABEL[outcome] ?? "Outcome recorded", outcomeDetail(job), undefined, SYSTEM_ACTOR);
}

function outcomeDetail(job: Job) {
  const drops = job.stops.filter((s) => s.kind === "delivery");
  const n = (st: Stop["status"]) => drops.filter((s) => s.status === st).length;
  return `${n("completed")} of ${drops.length} ${drops.length === 1 ? "drop" : "drops"} completed${n("failed") ? `, ${n("failed")} failed` : ""}${n("skipped") ? `, ${n("skipped")} not delivered` : ""}`;
}

const awaitingPod = (job: Job, stop: Stop): ProofOfDelivery => ({
  id: `pod_${stop.id}`,
  jobId: job.id,
  stopId: stop.id,
  status: "awaiting",
  recipientName: null,
  capturedAt: null,
  capturedBy: null,
  signature: null,
  photos: [],
  geo: { status: "not_requested" },
  source: "recorded",
  location: stop.place,
  exception: "none",
  note: "Awaiting proof of delivery",
});

/** Shared guards for the per-stop commands. */
function stopGuard(ctx: Ctx, jobId: string, stopId: string): { job: Job; stop: Stop } | string {
  const { state, actor } = ctx;
  const e = need(actor, "job.progress");
  if (e) return e;
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return "Job not found.";
  const scope = jobScopeError(actor, job);
  if (scope) return scope;
  if (actor.role === "company_driver" && job.driverId !== actor.driverId) return "This job is assigned to another driver.";
  const stop = job.stops.find((s) => s.id === stopId);
  if (!stop || stop.kind !== "delivery") return "Delivery stop not found.";
  if (!DELIVERY_PHASE.includes(job.status)) return "Load the goods and set off before working delivery stops.";
  // Drops are worked in the planned order; no override exists.
  if (nextDeliveryStop(job)?.id !== stop.id) return isResolvedStop(stop) ? "This stop already has an outcome." : "Resolve the earlier drops first.";
  return { job, stop };
}

const patchStop = (job: Job, stopId: string, patch: Partial<Stop>): Job => ({ ...job, stops: job.stops.map((s) => (s.id === stopId ? { ...s, ...patch } : s)) });

function run(ctx: Ctx, cmd: OpsCommand): Result {
  const { state, actor, at } = ctx;
  const me = actorIdentity(actor, state);
  const quoteRange = ASSUMPTIONS.quoteRange.value;
  const ok = (next: OpsData, summary: string, entity: string): Result => ({ ok: true, state: next, summary, entity });

  switch (cmd.type) {
    case "acknowledgeAlert": {
      const e = need(actor, "alerts.ack");
      if (e) return deny(e);
      return ok({ ...state, alerts: replaceById(state.alerts, cmd.id, (a) => ({ ...a, acknowledged: true })) }, "Acknowledged alert", cmd.id);
    }
    case "acknowledgeAll": {
      const e = need(actor, "alerts.ack");
      if (e) return deny(e);
      const mine = (party: string | null) => actor.role === "super_admin" || party === null || party === actor.party;
      return ok({ ...state, alerts: state.alerts.map((a) => (mine(a.party) ? { ...a, acknowledged: true } : a)) }, "Acknowledged all alerts", "Alerts");
    }
    case "postLoad": {
      const e = need(actor, "load.post");
      if (e) return deny(e);
      if (cmd.load.postedBy !== actor.party) return deny("Loads can only be posted for your own company.");
      // Idempotency: the same submission (request id) or record id is accepted once.
      if (state.loads.some((l) => l.id === cmd.load.id || (cmd.load.requestId && l.requestId === cmd.load.requestId))) return deny("This load has already been posted.");
      if (cmd.load.stops.length < 2 || cmd.load.stops.length > 8) return deny("A load needs between 2 and 8 stops.");
      if (cmd.load.stops[0].kind !== "collection" || cmd.load.stops.slice(1).some((s) => s.kind !== "delivery")) return deny("A load starts with one collection followed by deliveries.");
      if (cmd.load.weightKg <= 0 || cmd.load.weightKg > ASSUMPTIONS.maxGrossWeightKg.value) return deny("Enter a valid weight.");
      if (!Number.isInteger(cmd.load.budgetPence) || cmd.load.budgetPence <= 0) return deny("Enter a valid budget.");
      if (cmd.load.paymentTermsDays !== undefined && !isPaymentTerm(cmd.load.paymentTermsDays)) return deny("Choose valid payment terms.");
      // Buyer risk is enforced on publish (a draft commits nothing yet).
      if (cmd.load.status !== "draft") {
        const risk = buyerRiskBlock(state, actor.party, cmd.load.budgetPence, { newCommitment: true });
        if (risk) return deny(risk);
      }
      const load: Load = { ...cmd.load, reference: nextLoadRef(state) };
      return ok({ ...state, loads: [load, ...state.loads] }, load.status === "draft" ? "Saved load draft" : "Posted load", load.reference);
    }
    case "publishDraft": {
      const load = state.loads.find((l) => l.id === cmd.loadId);
      if (!load) return deny("Load not found.");
      if (load.postedBy !== actor.party) return deny("Only the poster can publish this load.");
      if (load.status !== "draft") return deny("This load is already published.");
      const risk = buyerRiskBlock(state, actor.party, load.budgetPence, { newCommitment: true });
      if (risk) return deny(risk);
      return ok({ ...state, loads: replaceById(state.loads, load.id, (l) => ({ ...l, status: "open", postedAt: at })) }, "Published draft load", load.reference);
    }
    case "submitQuote": {
      const e = need(actor, "quote.submit");
      if (e) return deny(e);
      const load = state.loads.find((l) => l.id === cmd.loadId);
      if (!load) return deny("Load not found.");
      if (load.status !== "open" && load.status !== "quoted") return deny("This load is no longer accepting quotes.");
      if (load.postedBy === actor.party) return deny("You cannot quote on your own load.");
      if (!Number.isInteger(cmd.amountPence) || cmd.amountPence < quoteRange.min || cmd.amountPence > quoteRange.max) return deny("Enter a valid quote amount.");
      if (state.quotes.some((q) => q.loadId === load.id && q.carrier === actor.party && q.status === "pending")) return deny("You already have a live quote on this load.");
      const quote: Quote = {
        id: `quote_${load.id}_${actor.party.replace(/\W+/g, "")}_${state.quotes.length}`,
        loadId: load.id,
        carrier: actor.party,
        amountPence: cmd.amountPence,
        submittedAt: at,
        status: "pending",
        carrierRating: state.companies.find((c) => c.name === actor.party)?.rating ?? null,
        note: cmd.note || "Quote submitted",
      };
      return ok(
        { ...state, quotes: [...state.quotes, quote], loads: replaceById(state.loads, load.id, (l) => ({ ...l, status: "quoted" })) },
        "Submitted quote",
        load.reference,
      );
    }
    case "withdrawQuote": {
      const q = state.quotes.find((x) => x.id === cmd.quoteId);
      if (!q) return deny("Quote not found.");
      if (q.carrier !== actor.party) return deny("Only the quoting company can withdraw this quote.");
      if (q.status !== "pending") return deny("Only pending quotes can be withdrawn.");
      return ok({ ...state, quotes: replaceById(state.quotes, q.id, (x) => ({ ...x, status: "withdrawn" })) }, "Withdrew quote", q.id);
    }
    case "acceptQuote": {
      const e = need(actor, "quote.award");
      if (e) return deny(e);
      const quote = state.quotes.find((q) => q.id === cmd.quoteId);
      if (!quote) return deny("Quote not found.");
      const load = state.loads.find((l) => l.id === quote.loadId);
      if (!load) return deny("Load not found.");
      if (load.postedBy !== actor.party) return deny("Only the company that posted this load can award it.");
      if (quote.status !== "pending") return deny("This quote is no longer available.");
      // Idempotency: one award and one booking per load.
      if (load.status === "awarded" || state.jobs.some((j) => j.loadId === load.id && j.status !== "cancelled")) return deny("This load has already been awarded.");
      // Award converts the open load into a booking: its budget leaves the exposure, the quote enters it.
      const risk = buyerRiskBlock(state, actor.party, quote.amountPence, { newCommitment: false, replacingPence: load.budgetPence });
      if (risk) return deny(risk);
      const booked = bookingFromLoad({ load, quote, reference: nextJobRef(state), at, brokered: load.postedBy !== load.customer, by: ctx.by });
      // A load re-awarded after a carrier declined keeps the declined booking on record.
      const priorBookings = state.jobs.filter((j) => j.loadId === load.id).length;
      const job = priorBookings ? { ...booked, id: `${booked.id}_${priorBookings + 1}` } : booked;
      return ok(
        {
          ...state,
          quotes: state.quotes.map((q) => (q.loadId !== load.id ? q : { ...q, status: q.id === quote.id ? "accepted" : q.status === "pending" ? "declined" : q.status })),
          loads: replaceById(state.loads, load.id, (l) => ({ ...l, status: "awarded" })),
          jobs: [job, ...state.jobs],
        },
        `Awarded to ${quote.carrier}. Booking offer awaiting carrier acceptance (${job.reference})`,
        load.reference,
      );
    }
    case "respondToOffer": {
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      if (actor.role !== "company_admin" && actor.role !== "owner_driver") return deny(`${ROLES[actor.role].label} accounts cannot accept booking offers.`);
      if (job.carrier !== actor.party) return deny("This booking offer was made to another company.");
      if (job.status !== "offer_pending") return deny("This booking offer has already been answered.");
      if (cmd.accept) {
        const updated = event({ ...job, status: "awaiting_driver" }, ctx, "offer_accepted", "Carrier accepted", `${actor.party} accepted the booking offer`);
        return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => updated) }, "Accepted booking offer", job.reference);
      }
      const reason = cmd.reason?.trim() ?? "";
      if (reason.length < 3) return deny("Give a reason for declining.");
      // Declining reopens the load on the exchange for new quotes; the declined carrier's quote is closed.
      const declined = event({ ...job, status: "cancelled", stops: job.stops.map((s) => ({ ...s, status: "cancelled" as const, outcomeAt: at, outcomeReason: reason })) }, ctx, "offer_declined", "Carrier declined", reason);
      return ok(
        {
          ...state,
          jobs: replaceById(state.jobs, job.id, () => declined),
          quotes: state.quotes.map((q) => (q.loadId === job.loadId && q.carrier === job.carrier && q.status === "accepted" ? { ...q, status: "withdrawn" } : q)),
          loads: state.loads.map((l) => (l.id === job.loadId ? { ...l, status: "open" } : l)),
        },
        "Declined booking offer. The load is back on the exchange.",
        job.reference,
      );
    }
    case "addCollectionPhoto": {
      const e = need(actor, "job.progress");
      if (e) return deny(e);
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      const scope = jobScopeError(actor, job);
      if (scope) return deny(scope);
      if (actor.role === "company_driver" && job.driverId !== actor.driverId) return deny("This job is assigned to another driver.");
      if (job.status !== "at_collection") return deny("Collection photos are taken at the collection point.");
      const p = cmd.photo;
      if (p.kind !== "photo" || !p.mimeType.startsWith("image/") || p.bytes <= 0 || p.bytes > ASSUMPTIONS.podPhotoMaxBytes.value) return deny("Photos must be images within the size limit.");
      if (p.persisted) return deny("Evidence storage is not connected in this prototype.");
      if (job.collectionPhotos.length >= ASSUMPTIONS.podMaxPhotos.value) return deny(`Attach at most ${ASSUMPTIONS.podMaxPhotos.value} photos.`);
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, (j) => ({ ...j, collectionPhotos: [...j.collectionPhotos, p] })) }, "Added collection photo", job.reference);
    }
    case "declineQuote": {
      const quote = state.quotes.find((q) => q.id === cmd.quoteId);
      const load = quote && state.loads.find((l) => l.id === quote.loadId);
      if (!quote || !load) return deny("Quote not found.");
      if (load.postedBy !== actor.party) return deny("Only the company that posted this load can decline quotes.");
      if (quote.status !== "pending") return deny("This quote is no longer pending.");
      return ok({ ...state, quotes: replaceById(state.quotes, quote.id, (q) => ({ ...q, status: "declined" })) }, "Declined quote", load.reference);
    }
    case "assignDriver": {
      const e = need(actor, "job.assign");
      if (e) return deny(e);
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      const driver = state.drivers.find((d) => d.id === cmd.driverId);
      if (!job || !driver) return deny("Job or driver not found.");
      if (job.carrier !== actor.party) return deny("Only the awarded carrier can assign a driver.");
      if (driver.company !== job.carrier) return deny("That driver is not part of your company.");
      if (job.status !== "awaiting_driver" && job.status !== "assigned") return deny("A driver can only be assigned before they accept.");
      const vehicle = state.vehicles.find((v) => v.id === driver.vehicleId);
      if (vehicle?.status === "maintenance") return deny(`${vehicle.registration} is off road for maintenance.`);
      const selfAssigned = driver.kind === "owner" && driver.company === actor.party && actor.role === "owner_driver";
      let updated = event({ ...job, driverId: driver.id, vehicleId: driver.vehicleId, status: selfAssigned ? "accepted" : "assigned" }, ctx, "driver_assigned", "Driver assigned", `${driver.name} (${vehicle?.registration ?? "no vehicle"})`);
      // An owner driver assigning themselves is also their acceptance; record it.
      if (selfAssigned) updated = event(updated, ctx, "driver_accepted", "Driver accepted", "Owner driver self-assigned");
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => updated) }, `Assigned ${driver.name}`, job.reference);
    }
    case "respondToJob": {
      const e = need(actor, "job.respond");
      if (e) return deny(e);
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      if (job.driverId !== actor.driverId) return deny("This job is assigned to another driver.");
      if (job.status !== "assigned") return deny("This job is not waiting for your response.");
      const updated = cmd.accept
        ? event({ ...job, status: "accepted" }, ctx, "driver_accepted", "Driver accepted", "Accepted from driver app")
        : event({ ...job, status: "awaiting_driver", driverId: null, vehicleId: null }, ctx, "driver_declined", "Driver declined", "Returned to dispatch for reassignment");
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => updated) }, cmd.accept ? "Accepted job" : "Declined job", job.reference);
    }
    case "setJobStatus": {
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      const e = need(actor, transitionPermission(cmd.status));
      if (e) return deny(cmd.status === "cancelled" ? `${ROLES[actor.role].label} accounts cannot cancel jobs.` : e);
      const scope = jobScopeError(actor, job, cmd.status === "cancelled");
      if (scope) return deny(scope);
      if (actor.role === "company_driver" && job.driverId !== actor.driverId) return deny("This job is assigned to another driver.");
      if (!canTransition(job.status, cmd.status)) return deny(`A job cannot move from "${job.status.replace(/_/g, " ")}" to "${cmd.status.replace(/_/g, " ")}".`);
      if (["to_collection", "at_collection"].includes(cmd.status) && !job.driverId) return deny("Assign a driver before starting the job.");
      if (REASON_REQUIRED.includes(cmd.status) && (cmd.note?.trim().length ?? 0) < 3) return deny("Give a reason for this outcome.");
      if (cmd.status === "collected" && job.collectionPhotos.length < ASSUMPTIONS.collectionPhotoMin.value) return deny("Take a collection photo before marking the goods as loaded.");
      const next: OpsData = { ...state, jobs: replaceById(state.jobs, job.id, (j) => applyStatus(j, cmd.status, ctx, cmd.note)) };
      return ok(next, TRANSITION_LABEL[cmd.status] ?? "Updated status", job.reference);
    }
    case "arriveStop": {
      const g = stopGuard(ctx, cmd.jobId, cmd.stopId);
      if (typeof g === "string") return deny(g);
      if (g.stop.status !== "pending") return deny("You have already arrived at this stop.");
      const job = event({ ...patchStop(g.job, g.stop.id, { status: "arrived", outcomeAt: at }), status: "at_delivery" }, ctx, "stop_arrived", "Arrived at delivery", g.stop.place.city, g.stop.id);
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => job) }, `Arrived at ${g.stop.place.city}`, job.reference);
    }
    case "completeStop": {
      const g = stopGuard(ctx, cmd.jobId, cmd.stopId);
      if (typeof g === "string") return deny(g);
      if (g.stop.status !== "arrived") return deny("Mark arrival at this stop before completing it.");
      const pods = state.pods.some((p) => p.stopId === g.stop.id) ? state.pods : [...state.pods, awaitingPod(g.job, g.stop)];
      const done = event(patchStop(g.job, g.stop.id, { status: "completed", outcomeAt: at }), ctx, "stop_completed", "Drop completed", `${g.stop.place.city}: proof of delivery required`, g.stop.id);
      const job = settleJob(done, pods, ctx);
      return ok({ ...state, pods, jobs: replaceById(state.jobs, job.id, () => job) }, `Completed drop at ${g.stop.place.city}`, job.reference);
    }
    case "failStop":
    case "skipStop": {
      const g = stopGuard(ctx, cmd.jobId, cmd.stopId);
      if (typeof g === "string") return deny(g);
      const reason = cmd.reason.trim();
      if (reason.length < 3) return deny("Give a reason for this outcome.");
      if (cmd.type === "skipStop" && g.stop.status !== "pending") return deny("You have arrived at this stop: record a failed delivery instead.");
      if (cmd.type === "failStop" && g.stop.status !== "arrived") return deny("Mark arrival before recording a failed delivery, or record the drop as not delivered.");
      const failed = cmd.type === "failStop";
      const marked = event(
        patchStop(g.job, g.stop.id, { status: failed ? "failed" : "skipped", outcomeAt: at, outcomeReason: reason }),
        ctx,
        failed ? "stop_failed" : "stop_skipped",
        failed ? "Delivery failed" : "Drop not delivered",
        `${g.stop.place.city}: ${reason}`,
        g.stop.id,
      );
      const job = settleJob(marked, state.pods, ctx);
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => job) }, failed ? `Failed delivery at ${g.stop.place.city}` : `Drop at ${g.stop.place.city} not delivered`, job.reference);
    }
    case "setCharge": {
      const e = need(actor, "invoice.manage");
      if (e) return deny(e);
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      if (job.bookedBy !== actor.party || job.bookedBy === job.customer) return deny("Only the booking broker can set the customer charge.");
      if (!Number.isInteger(cmd.chargePence) || cmd.chargePence < quoteRange.min || cmd.chargePence > quoteRange.max) return deny("Enter a valid customer charge.");
      if (state.invoices.some((i) => i.jobId === job.id && i.issuer === actor.party && i.status !== "credited")) return deny("The customer has already been invoiced. Credit the invoice before changing the charge.");
      if (job.status === "cancelled") return deny("This job is cancelled.");
      const updated = event({ ...job, chargePence: cmd.chargePence, chargeSource: "entered" }, ctx, "charge_set", "Customer charge set", `${(cmd.chargePence / 100).toFixed(2)} GBP`);
      return ok({ ...state, jobs: replaceById(state.jobs, job.id, () => updated) }, "Set customer charge", job.reference);
    }
    case "capturePod": {
      const e = need(actor, "pod.capture");
      if (e) return deny(e);
      const pod = state.pods.find((p) => p.id === cmd.podId);
      const job = pod && state.jobs.find((j) => j.id === pod.jobId);
      if (!pod || !job) return deny("Proof of delivery record not found.");
      const scope = jobScopeError(actor, job);
      if (scope) return deny(scope);
      if (actor.role === "company_driver" && job.driverId !== actor.driverId) return deny("This job is assigned to another driver.");
      if (pod.status !== "awaiting") return deny("Proof of delivery has already been captured for this stop.");
      if (job.stops.find((s) => s.id === pod.stopId)?.status !== "completed") return deny("Complete the drop before capturing proof of delivery.");
      if (cmd.recipientName.trim().length < 2) return deny("Enter the recipient's name.");
      if (ASSUMPTIONS.podRequiresSignature.value && !cmd.signature) return deny("Capture the recipient's signature.");
      const evidence = [...(cmd.signature ? [cmd.signature] : []), ...cmd.photos];
      if (cmd.photos.length < ASSUMPTIONS.podMinPhotos.value) return deny(`Attach at least ${ASSUMPTIONS.podMinPhotos.value} photo of the delivered goods.`);
      if (cmd.photos.length > ASSUMPTIONS.podMaxPhotos.value) return deny(`Attach at most ${ASSUMPTIONS.podMaxPhotos.value} photos.`);
      if (cmd.photos.some((p) => p.kind !== "photo" || !p.mimeType.startsWith("image/") || p.bytes <= 0 || p.bytes > ASSUMPTIONS.podPhotoMaxBytes.value)) return deny("Photos must be images within the size limit.");
      if (cmd.signature && (cmd.signature.kind !== "signature" || cmd.signature.bytes <= 0)) return deny("The signature is empty.");
      // This prototype never persists evidence; claiming otherwise is rejected.
      if (evidence.some((x) => x.persisted)) return deny("Evidence storage is not connected in this prototype.");
      if (cmd.exception !== "none" && cmd.note.trim().length < 3) return deny("Describe the exception.");
      const status: PodStatus = cmd.exception === "none" ? "captured" : "disputed";
      const pods = replaceById(state.pods, pod.id, (p) => ({
        ...p,
        status,
        recipientName: cmd.recipientName.trim(),
        capturedAt: at,
        capturedBy: actor.id,
        signature: cmd.signature,
        photos: cmd.photos,
        geo: cmd.geo,
        source: "recorded" as const,
        exception: cmd.exception,
        note: cmd.note.trim() || (status === "captured" ? "Delivered in full" : "Exception recorded"),
      }));
      const logged = event(job, ctx, "pod_captured", "Proof of delivery captured", `${pod.location.city}: ${cmd.exception === "none" ? "clean" : cmd.exception}`, pod.stopId);
      // Capturing the last missing POD settles a job that was waiting on evidence.
      const settled = logged.status === "pod_pending" && deriveOutcome(logged, pods) === "delivered"
        ? event({ ...logged, status: "delivered" }, ctx, "job_outcome", "Delivered", outcomeDetail(logged), undefined, SYSTEM_ACTOR)
        : logged;
      return ok({ ...state, pods, jobs: replaceById(state.jobs, job.id, () => settled) }, "Captured proof of delivery", job.reference);
    }
    case "resolvePod": {
      const e = need(actor, "pod.resolve");
      if (e) return deny(e);
      const pod = state.pods.find((p) => p.id === cmd.id);
      const job = pod && state.jobs.find((j) => j.id === pod.jobId);
      if (!pod || !job) return deny("Proof of delivery record not found.");
      if (actor.role !== "super_admin" && job.carrier !== actor.party && job.bookedBy !== actor.party) return deny("This booking belongs to another company.");
      if (pod.status !== "disputed") return deny("Only disputed PODs can be resolved.");
      return ok({ ...state, pods: replaceById(state.pods, pod.id, (p) => ({ ...p, status: "captured", note: `${p.note}. Resolved by ${ctx.by.name}` })) }, "Resolved POD dispute", job.reference);
    }
    case "createInvoice": {
      const e = need(actor, "invoice.manage");
      if (e) return deny(e);
      const job = state.jobs.find((j) => j.id === cmd.jobId);
      if (!job) return deny("Job not found.");
      const issuerIsCarrier = job.carrier === actor.party;
      const issuerIsBroker = job.bookedBy === actor.party && job.bookedBy !== job.customer;
      if (!issuerIsCarrier && !issuerIsBroker) return deny("Only the carrier or booking broker can invoice this job.");
      // Partial delivery (R2 decision): the agreed price is invoiced, flagged partial; the buyer reviews and approves before payment.
      const partial = job.status === "partially_delivered";
      if (job.status !== "delivered" && !partial) return deny("Invoices can only be raised after delivery.");
      const pods = state.pods.filter((p) => p.jobId === job.id);
      const completed = job.stops.filter((s) => s.kind === "delivery" && s.status === "completed");
      if (completed.some((s) => !pods.some((p) => p.stopId === s.id && p.status === "captured"))) return deny("Complete proof of delivery for every stop before invoicing.");
      if (state.invoices.some((i) => i.jobId === job.id && i.issuer === actor.party && i.status !== "credited")) return deny("An invoice already exists for this job.");
      const net = issuerIsCarrier ? job.valuePence : job.chargePence;
      if (net === null) return deny("Set the customer charge before invoicing.");
      const taxCode = ASSUMPTIONS.defaultTaxCode.value;
      const invoice: Invoice = {
        id: `inv_${job.id}_${actor.party.replace(/\W+/g, "")}_${state.invoices.length}`,
        number: nextInvoiceNumber(state),
        jobId: job.id,
        issuer: actor.party,
        customer: issuerIsCarrier ? job.bookedBy : job.customer,
        currency: "GBP",
        netPence: net,
        vatPence: vatFor(net, taxCode),
        taxCode,
        issuedAt: at,
        dueAt: dueDateFor(at, job.paymentTermsDays),
        paidAt: null,
        status: "ready",
        approvedAt: null,
        extended: false,
        partial,
      };
      return ok(
        { ...state, invoices: [invoice, ...state.invoices], jobs: replaceById(state.jobs, job.id, (j) => event(j, ctx, "invoice_created", "Invoice created", `${invoice.number}${partial ? " (partial delivery)" : ""}`)) },
        `Created ${invoice.number}`,
        job.reference,
      );
    }
    case "approveInvoice":
    case "extendInvoice": {
      const e = need(actor, "invoice.pay");
      if (e) return deny(e);
      const inv = state.invoices.find((i) => i.id === cmd.id);
      if (!inv) return deny("Invoice not found.");
      if (inv.customer !== actor.party) return deny("Only the invoiced company can do this.");
      if (cmd.type === "approveInvoice") {
        if (inv.status !== "sent" && inv.status !== "overdue") return deny("Only sent invoices can be approved.");
        if (inv.approvedAt) return deny("This invoice is already approved.");
        return ok({ ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, approvedAt: at })) }, "Approved invoice for payment", inv.number);
      }
      if (inv.status !== "sent" && inv.status !== "overdue") return deny("Only unpaid sent invoices can be extended.");
      if (inv.extended) return deny("The one-off extension has already been used on this invoice.");
      const days = ASSUMPTIONS.paymentExtensionDays.value;
      const dueAt = new Date(Date.parse(inv.dueAt) + days * 86_400_000).toISOString();
      return ok(
        { ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, extended: true, dueAt, status: Date.parse(dueAt) > Date.parse(at) ? "sent" : i.status })) },
        `Extended due date by ${days} days`,
        inv.number,
      );
    }
    case "sendInvoice":
    case "markInvoicePaid":
    case "creditInvoice":
    case "payInvoice": {
      const inv = state.invoices.find((i) => i.id === cmd.id);
      if (!inv) return deny("Invoice not found.");
      if (cmd.type === "payInvoice") {
        const e = need(actor, "invoice.pay");
        if (e) return deny(e);
        if (inv.customer !== actor.party) return deny("Only the invoiced company can pay this invoice.");
        const block = paymentBlock(inv);
        if (block) return deny(block);
        return ok({ ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, status: "processing" })) }, "Started payment (simulated)", inv.number);
      }
      const e = need(actor, "invoice.manage");
      if (e) return deny(e);
      if (inv.issuer !== actor.party) return deny("Only the issuing company can manage this invoice.");
      if (cmd.type === "sendInvoice") {
        if (inv.status !== "ready") return deny("Only invoices ready to send can be sent.");
        // Terms run from the day the invoice is sent.
        const job = state.jobs.find((j) => j.id === inv.jobId);
        const terms = job?.paymentTermsDays ?? ASSUMPTIONS.paymentTermsDays.value;
        return ok({ ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, status: "sent", issuedAt: at, dueAt: dueDateFor(at, terms) })) }, "Sent invoice", inv.number);
      }
      if (cmd.type === "markInvoicePaid") {
        if (!["sent", "overdue", "processing"].includes(inv.status)) return deny("This invoice is not awaiting payment.");
        return ok({ ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, status: "paid", paidAt: at })) }, "Recorded payment", inv.number);
      }
      if (inv.status === "paid" || inv.status === "credited") return deny("Paid or credited invoices cannot be credited.");
      return ok({ ...state, invoices: replaceById(state.invoices, inv.id, (i) => ({ ...i, status: "credited" })) }, "Issued credit note", inv.number);
    }
    case "reviewDocument": {
      const e = need(actor, "document.review");
      if (e) return deny(e);
      const doc = state.documents.find((d) => d.id === cmd.id);
      if (!doc) return deny("Document not found.");
      if (doc.status !== "in_review") return deny("Only documents awaiting review can be approved or rejected.");
      if (!cmd.approve && !cmd.reason?.trim()) return deny("Give a rejection reason so the holder can resubmit.");
      const status: ComplianceStatus = cmd.approve ? "valid" : "rejected";
      return ok(
        { ...state, documents: replaceById(state.documents, doc.id, (d) => ({ ...d, status, rejectionReason: cmd.approve ? null : (cmd.reason ?? null) })) },
        cmd.approve ? "Approved document" : "Rejected document",
        `${doc.type} · ${doc.entityName}`,
      );
    }
    case "resubmitDocument": {
      const e = need(actor, "document.submit");
      if (e) return deny(e);
      const doc = state.documents.find((d) => d.id === cmd.id);
      if (!doc) return deny("Document not found.");
      if (doc.ownerParty !== actor.party) return deny("Only the accountable company can resubmit this document.");
      if (doc.status === "in_review") return deny("This document is already awaiting review.");
      // The expiry comes from the document itself; no default validity is invented.
      const expires = Date.parse(cmd.expiresAt);
      if (!Number.isFinite(expires) || expires <= Date.parse(at)) return deny("Enter the expiry date shown on the new document.");
      return ok(
        { ...state, documents: replaceById(state.documents, doc.id, (d) => ({ ...d, status: "in_review", uploadedAt: at, rejectionReason: null, expiresAt: new Date(expires).toISOString() })) },
        "Resubmitted document",
        `${doc.type} · ${doc.entityName}`,
      );
    }
    case "toggleAvailability": {
      const driver = state.drivers.find((d) => d.id === cmd.driverId);
      if (!driver) return deny("Driver not found.");
      const own = can(actor.role, "availability.own") && actor.driverId === driver.id;
      const managed = can(actor.role, "availability.manage") && driver.company === actor.party;
      if (!own && !managed) return deny("You can only change availability for your own drivers.");
      return ok(
        { ...state, drivers: replaceById(state.drivers, driver.id, (d) => ({ ...d, weekAvailability: d.weekAvailability.map((v, i) => (i === cmd.day ? !v : v)) })) },
        "Changed availability",
        driver.name,
      );
    }
    case "saveLoadAlertPrefs": {
      const driver = state.drivers.find((d) => d.id === cmd.driverId);
      // Main RLS: a driver reads and writes only their own preferences row.
      if (!driver || actor.driverId !== driver.id) return deny("You can only change your own load alerts.");
      const v = validateLoadAlertPrefs(cmd.prefs);
      if (!v.ok) return deny(v.error);
      return ok(
        { ...state, drivers: replaceById(state.drivers, driver.id, (d) => ({ ...d, loadAlertPrefs: v.prefs })) },
        v.prefs.enabled ? "Saved load alert preferences" : "Turned load alerts off",
        driver.name,
      );
    }
    case "sendMessage": {
      const e = need(actor, "messenger.use");
      if (e) return deny(e);
      const body = cmd.body.trim();
      if (!body) return deny("Write a message first.");
      if (body.length > 2000) return deny("Messages are limited to 2,000 characters.");
      const existing = state.conversations.find((c) => c.id === cmd.conversationId);
      if (!existing && !cmd.open) return deny("Conversation not found.");
      if (existing && actor.role !== "super_admin" && !existing.participants.includes(me)) return deny("You are not part of this conversation.");
      const base: Conversation = existing ?? {
        id: cmd.conversationId,
        kind: cmd.open?.kind ?? "direct",
        refId: cmd.open?.refId ?? null,
        subject: cmd.open?.subject ?? "Conversation",
        participants: [...new Set([me, ...(cmd.open?.participants ?? [])])],
        messages: [],
        unreadBy: [],
      };
      const updated: Conversation = {
        ...base,
        messages: [...base.messages, { id: `${base.id}_m${base.messages.length}`, at, from: me, body }],
        unreadBy: base.participants.filter((p) => p !== me),
      };
      return ok({ ...state, conversations: [updated, ...state.conversations.filter((c) => c.id !== base.id)] }, "Sent message", base.subject);
    }
    case "markRead": {
      const conv = state.conversations.find((c) => c.id === cmd.conversationId);
      if (!conv || !conv.unreadBy.includes(me)) return deny("");
      return ok({ ...state, conversations: replaceById(state.conversations, conv.id, (c) => ({ ...c, unreadBy: c.unreadBy.filter((p) => p !== me) })) }, "", "");
    }
    case "setBuyerRisk": {
      const e = need(actor, "platform.govern");
      if (e) return deny(e);
      const co = state.companies.find((c) => c.id === cmd.companyId);
      if (!co) return deny("Company not found.");
      if (co.name === PLATFORM_PARTY) return deny("The platform company is always cleared.");
      const reason = cmd.reason.trim();
      if (reason.length < ASSUMPTIONS.buyerRiskReasonMin.value) return deny(`Give an audited reason of at least ${ASSUMPTIONS.buyerRiskReasonMin.value} characters.`);
      const riskOverride = cmd.mode ? { mode: cmd.mode, reason, at, by: ctx.by.name } : null;
      return ok(
        { ...state, companies: replaceById(state.companies, co.id, (c) => ({ ...c, riskOverride })) },
        cmd.mode ? `Set buyer risk to ${cmd.mode}: ${reason}` : `Cleared buyer risk override: ${reason}`,
        co.name,
      );
    }
    case "setCompanyVerification": {
      const e = need(actor, "platform.govern");
      if (e) return deny(e);
      const co = state.companies.find((c) => c.id === cmd.companyId);
      if (!co) return deny("Company not found.");
      if (cmd.status === "rejected" && !cmd.reason?.trim()) return deny("Give a rejection reason.");
      return ok(
        { ...state, companies: replaceById(state.companies, co.id, (c) => ({ ...c, verification: cmd.status, rejectionReason: cmd.status === "rejected" ? (cmd.reason ?? null) : null })) },
        `Set verification to ${cmd.status}`,
        co.name,
      );
    }
    case "setUserStatus": {
      const e = need(actor, "platform.govern");
      if (e) return deny(e);
      const u = state.users.find((x) => x.id === cmd.userId);
      if (!u) return deny("User not found.");
      if (u.party === PLATFORM_PARTY) return deny("Platform accounts are managed separately.");
      return ok({ ...state, users: replaceById(state.users, u.id, (x) => ({ ...x, status: cmd.status })) }, `Set user ${cmd.status}`, u.name);
    }
  }
}

/** Run a command without changing state, to show the outcome before dispatch. */
const ctxFor = (state: OpsData, action: OpsAction): Ctx => ({
  state,
  actor: action.actor,
  at: action.at,
  by: eventActor(action.actor, state.drivers.find((d) => d.id === action.actor.driverId)?.name),
});

export function checkCommand(state: OpsData, action: OpsAction): string | null {
  const r = run(ctxFor(state, action), action);
  return r.ok ? null : r.reason;
}

function audit(state: OpsData, action: OpsAction, outcome: AuditEntry["outcome"], detail: string, entity: string): OpsData {
  if (action.type === "markRead") return state;
  const by = ctxFor(state, action).by;
  const entry: AuditEntry = {
    id: `aud_live_${state.audit.length}_${action.at}`,
    at: action.at,
    source: "recorded",
    actorId: by.id,
    actorName: by.name,
    role: action.actor.role,
    roleLabel: ROLES[action.actor.role].label,
    party: action.actor.party,
    authUserId: action.auth?.userId ?? null,
    authEmail: action.auth?.email ?? null,
    // No authorising server exists in this prototype: the role is a client-side demo switch.
    authorisedBy: "client_demo",
    action: action.type.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
    entity,
    detail,
    outcome,
  };
  return { ...state, audit: [entry, ...state.audit] };
}

export function opsReducer(state: OpsData, action: OpsAction): OpsData {
  const r = run(ctxFor(state, action), action);
  if (!r.ok) return r.reason ? audit(state, action, "denied", r.reason, action.type) : state;
  return audit(r.state, action, "success", r.summary, r.entity);
}

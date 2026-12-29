import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { deriveOutcome, lifecycleStages, nextDeliveryStop } from "./lifecycle.ts";
import { checkCommand, opsReducer, type OpsAction, type OpsCommand } from "./ops-store.ts";
import { ROLES, type Role } from "./roles.ts";
import type { EvidenceItem, Job, OpsData, Place, Stop } from "./types.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const AT = new Date(NOW).toISOString();
const AUTH = { userId: "auth_user_1", email: "tester@example.com" };
const act = (role: Role, cmd: OpsCommand): OpsAction => ({ ...cmd, actor: ROLES[role].persona, at: AT, auth: AUTH }) as OpsAction;
const apply = (state: OpsData, role: Role, cmd: OpsCommand) => ({ error: checkCommand(state, act(role, cmd)), state: opsReducer(state, act(role, cmd)) });
const jobOf = (s: OpsData, id: string) => {
  const j = s.jobs.find((x) => x.id === id);
  if (!j) throw new Error(`job ${id} missing`);
  return j;
};

const PLACE: Place = { city: "Leeds", region: "West Yorkshire", lat: 53.8, lng: -1.55 };
const stop = (id: string, kind: Stop["kind"], status: Stop["status"] = "pending"): Stop => ({
  id,
  kind,
  place: { ...PLACE, city: id },
  at: AT,
  timing: "by",
  contactName: "A Person",
  contactPhone: "07000 000000",
  reference: "",
  status,
  outcomeAt: null,
  outcomeReason: null,
});

/**
 * A three-drop job for the owner driver persona, in transit, injected into the
 * demo dataset so every guard runs against the real store.
 */
function withMultiDrop(): { state: OpsData; jobId: string; drops: string[] } {
  const base = generateDemoData(NOW);
  const persona = ROLES.owner_driver.persona;
  const template = base.jobs[0];
  const job: Job = {
    ...template,
    id: "job_test",
    reference: "XD-J99999",
    loadId: null,
    customer: "Test Customer",
    bookedBy: "Test Customer",
    carrier: persona.party,
    driverId: persona.driverId,
    vehicleId: "veh_1",
    stops: [stop("Origin", "collection", "completed"), stop("DropA", "delivery"), stop("DropB", "delivery"), stop("DropC", "delivery")],
    status: "in_transit",
    events: [],
    chargePence: template.valuePence,
    chargeSource: "direct",
  };
  return { state: { ...base, jobs: [job, ...base.jobs] }, jobId: job.id, drops: ["DropA", "DropB", "DropC"] };
}

const sig: EvidenceItem = { kind: "signature", ref: "blob:sig", mimeType: "image/png", bytes: 1200, capturedAt: AT, persisted: false };
const photo: EvidenceItem = { kind: "photo", ref: "blob:p1", mimeType: "image/jpeg", bytes: 50_000, capturedAt: AT, persisted: false };
const pod = (podId: string): OpsCommand => ({ type: "capturePod", podId, recipientName: "Sarah Collins", exception: "none", note: "", signature: sig, photos: [photo], geo: { status: "not_requested" } });

/** Run a sequence of owner-driver commands, failing loudly on any denial. */
function run(state: OpsData, cmds: OpsCommand[]): OpsData {
  return cmds.reduce((s, c) => {
    const r = apply(s, "owner_driver", c);
    if (r.error) throw new Error(`${c.type}: ${r.error}`);
    return r.state;
  }, state);
}

describe("independent multi-stop execution", () => {
  it("resolves drops one at a time in planned order", () => {
    const { state, jobId, drops } = withMultiDrop();
    const s1 = run(state, [{ type: "arriveStop", jobId, stopId: drops[0] }]);
    expect(jobOf(s1, jobId).stops.map((s) => s.status)).toEqual(["completed", "arrived", "pending", "pending"]);
    expect(jobOf(s1, jobId).status).toBe("at_delivery");
    // Completing drop A leaves B and C untouched (the old code marked earlier drops completed in bulk).
    const s2 = run(s1, [{ type: "completeStop", jobId, stopId: drops[0] }]);
    expect(jobOf(s2, jobId).stops.map((s) => s.status)).toEqual(["completed", "completed", "pending", "pending"]);
    expect(jobOf(s2, jobId).status).toBe("in_transit");
  });

  it("denies working a later drop before the earlier one has an outcome", () => {
    const { state, jobId, drops } = withMultiDrop();
    expect(apply(state, "owner_driver", { type: "arriveStop", jobId, stopId: drops[1] }).error).toMatch(/earlier drops/);
  });

  it("requires arrival before completion or failure", () => {
    const { state, jobId, drops } = withMultiDrop();
    expect(apply(state, "owner_driver", { type: "completeStop", jobId, stopId: drops[0] }).error).toMatch(/arrival/);
    expect(apply(state, "owner_driver", { type: "failStop", jobId, stopId: drops[0], reason: "Site closed" }).error).toMatch(/arrival/);
  });

  it("requires a reason for failed and not-delivered drops", () => {
    const { state, jobId, drops } = withMultiDrop();
    expect(apply(state, "owner_driver", { type: "skipStop", jobId, stopId: drops[0], reason: " " }).error).toMatch(/reason/);
  });

  it("does not let a company driver work another driver's job", () => {
    const { state, jobId, drops } = withMultiDrop();
    expect(apply(state, "company_driver", { type: "arriveStop", jobId, stopId: drops[0] }).error).not.toBeNull();
  });

  it("never treats a job with a failed drop as delivered", () => {
    const { state, jobId, drops } = withMultiDrop();
    const s = run(state, [
      { type: "arriveStop", jobId, stopId: drops[0] },
      { type: "completeStop", jobId, stopId: drops[0] },
      { type: "arriveStop", jobId, stopId: drops[1] },
      { type: "failStop", jobId, stopId: drops[1], reason: "Site closed on arrival" },
      { type: "arriveStop", jobId, stopId: drops[2] },
      { type: "completeStop", jobId, stopId: drops[2] },
      pod(`pod_${drops[0]}`),
      pod(`pod_${drops[2]}`),
    ]);
    const job = jobOf(s, jobId);
    expect(job.status).toBe("partially_delivered");
    expect(job.stops[2]).toMatchObject({ status: "failed", outcomeReason: "Site closed on arrival" });
    // No POD is created for the failed drop.
    expect(s.pods.some((p) => p.stopId === drops[1])).toBe(false);
    // Partial delivery is invoiced at the agreed price, flagged for the buyer's review.
    const invoiced = apply(s, "owner_driver", { type: "createInvoice", jobId });
    expect(invoiced.error).toBeNull();
    expect(invoiced.state.invoices[0]).toMatchObject({ partial: true, netPence: job.valuePence, approvedAt: null });
  });

  it("marks the job failed when every drop fails or is skipped", () => {
    const { state, jobId, drops } = withMultiDrop();
    const s = run(state, [
      { type: "skipStop", jobId, stopId: drops[0], reason: "Customer cancelled this drop" },
      { type: "arriveStop", jobId, stopId: drops[1] },
      { type: "failStop", jobId, stopId: drops[1], reason: "Refused" },
      { type: "skipStop", jobId, stopId: drops[2], reason: "Unable to reach the site" },
    ]);
    expect(jobOf(s, jobId).status).toBe("failed_delivery");
    expect(jobOf(s, jobId).stops.slice(1).map((x) => x.status)).toEqual(["skipped", "failed", "skipped"]);
  });

  it("waits for POD on every completed drop before the job is delivered", () => {
    const { state, jobId, drops } = withMultiDrop();
    const resolved = run(state, drops.flatMap((d): OpsCommand[] => [{ type: "arriveStop", jobId, stopId: d }, { type: "completeStop", jobId, stopId: d }]));
    expect(jobOf(resolved, jobId).status).toBe("pod_pending");
    const twoPods = run(resolved, [pod(`pod_${drops[0]}`), pod(`pod_${drops[1]}`)]);
    expect(jobOf(twoPods, jobId).status).toBe("pod_pending");
    expect(apply(twoPods, "owner_driver", { type: "createInvoice", jobId }).error).toMatch(/after delivery/);
    const all = run(twoPods, [pod(`pod_${drops[2]}`)]);
    expect(jobOf(all, jobId).status).toBe("delivered");
    expect(apply(all, "owner_driver", { type: "createInvoice", jobId }).error).toBeNull();
  });

  it("offers no job-level shortcut to delivered", () => {
    const { state, jobId } = withMultiDrop();
    expect(apply(state, "owner_driver", { type: "setJobStatus", jobId, status: "delivered" }).error).toMatch(/cannot move/);
    expect(apply(state, "owner_driver", { type: "setJobStatus", jobId, status: "at_delivery" }).error).toMatch(/cannot move/);
  });

  it("cancels every open stop with the reason when a job is cancelled", () => {
    const base = generateDemoData(NOW);
    const j = base.jobs.find((x) => x.carrier === ROLES.owner_driver.persona.party && x.status === "accepted");
    if (!j) throw new Error("no accepted owner-driver job");
    expect(apply(base, "owner_driver", { type: "setJobStatus", jobId: j.id, status: "cancelled" }).error).toMatch(/reason/);
    const s = apply(base, "owner_driver", { type: "setJobStatus", jobId: j.id, status: "cancelled", note: "Customer cancelled" }).state;
    expect(jobOf(s, j.id).stops.every((x) => x.status === "cancelled" && x.outcomeReason === "Customer cancelled")).toBe(true);
  });
});

describe("POD capture validation", () => {
  const ready = () => {
    const { state, jobId, drops } = withMultiDrop();
    return { s: run(state, [{ type: "arriveStop", jobId, stopId: drops[0] }, { type: "completeStop", jobId, stopId: drops[0] }]), podId: `pod_${drops[0]}` };
  };

  it("creates an awaiting POD only when the drop is completed", () => {
    const { state, drops } = withMultiDrop();
    expect(state.pods.some((p) => p.stopId === drops[0])).toBe(false);
    expect(ready().s.pods.find((p) => p.id === ready().podId)?.status).toBe("awaiting");
  });

  it("requires a recipient and a signature", () => {
    const { s, podId } = ready();
    expect(apply(s, "owner_driver", { ...pod(podId), recipientName: "" } as OpsCommand).error).toMatch(/recipient/);
    expect(apply(s, "owner_driver", { ...pod(podId), signature: null } as OpsCommand).error).toMatch(/signature/);
  });

  it("rejects non-image or oversized photos and too many photos", () => {
    const { s, podId } = ready();
    const bad = { ...photo, mimeType: "application/pdf" };
    expect(apply(s, "owner_driver", { ...pod(podId), photos: [bad] } as OpsCommand).error).toMatch(/images/);
    expect(apply(s, "owner_driver", { ...pod(podId), photos: Array.from({ length: 11 }, () => photo) } as OpsCommand).error).toMatch(/at most 10/);
    // XDrive main: at least one photo.
    expect(apply(s, "owner_driver", { ...pod(podId), photos: [] } as OpsCommand).error).toMatch(/at least 1/);
  });

  it("refuses evidence that claims to be persisted (no storage is connected)", () => {
    const { s, podId } = ready();
    expect(apply(s, "owner_driver", { ...pod(podId), signature: { ...sig, persisted: true } } as OpsCommand).error).toMatch(/not connected/);
  });

  it("records evidence metadata, the capturing user and a recorded source", () => {
    const { s, podId } = ready();
    const captured = apply(s, "owner_driver", pod(podId)).state.pods.find((p) => p.id === podId);
    expect(captured).toMatchObject({ status: "captured", source: "recorded", capturedBy: ROLES.owner_driver.persona.id, signature: sig, photos: [photo] });
  });

  it("is idempotent: a second capture on the same stop is denied", () => {
    const { s, podId } = ready();
    const once = apply(s, "owner_driver", pod(podId)).state;
    expect(apply(once, "owner_driver", pod(podId)).error).toMatch(/already/);
  });
});

describe("evidence-based lifecycle", () => {
  it("never shows an earlier stage as done without evidence", () => {
    const { state, jobId } = withMultiDrop();
    const stages = lifecycleStages({ job: jobOf(state, jobId), load: undefined, quotes: [], pods: [], invoices: [] });
    // The injected job has no events and no load: nothing may be shown as done.
    expect(stages.filter((s) => s.state === "done")).toHaveLength(0);
  });

  it("labels recorded actions as recorded", () => {
    const { state, jobId, drops } = withMultiDrop();
    const s = run(state, [{ type: "arriveStop", jobId, stopId: drops[0] }]);
    const stage = lifecycleStages({ job: jobOf(s, jobId), load: undefined, quotes: [], pods: [], invoices: [] }).find((x) => x.key === "at_delivery");
    expect(stage).toMatchObject({ state: "done", evidence: "recorded" });
    const earlier = lifecycleStages({ job: jobOf(s, jobId), load: undefined, quotes: [], pods: [], invoices: [] }).find((x) => x.key === "assigned");
    expect(earlier?.state).toBe("not_recorded");
  });

  it("tags all generated job history as demo_generated", () => {
    for (const j of generateDemoData(NOW).jobs) for (const e of j.events) expect(e.source).toBe("demo_generated");
  });

  it("derives a generated job's outcome from its stops, never asserting delivered", () => {
    const data = generateDemoData(NOW);
    for (const j of data.jobs.filter((x) => ["delivered", "partially_delivered", "failed_delivery", "pod_pending"].includes(x.status))) {
      expect(nextDeliveryStop(j)).toBeUndefined();
      expect(deriveOutcome(j, data.pods)).toBe(j.status);
    }
    expect(data.jobs.some((j) => j.status === "partially_delivered" || j.status === "failed_delivery")).toBe(true);
  });
});

describe("audit identity", () => {
  it("records stable actor id, signed-in account and authorisation source", () => {
    const s = apply(generateDemoData(NOW), "customer", { type: "acknowledgeAll" }).state;
    expect(s.audit[0]).toMatchObject({
      source: "recorded",
      actorId: ROLES.customer.persona.id,
      role: "customer",
      party: ROLES.customer.persona.party,
      authUserId: AUTH.userId,
      authEmail: AUTH.email,
      authorisedBy: "client_demo",
    });
  });

  it("records denied attempts with the same identity", () => {
    const base = generateDemoData(NOW);
    const s = apply(base, "company_driver", { type: "createInvoice", jobId: base.jobs[0].id }).state;
    expect(s.audit[0]).toMatchObject({ outcome: "denied", actorId: ROLES.company_driver.persona.id, authUserId: AUTH.userId });
  });
});

describe("commercial rules", () => {
  it("leaves a brokered booking's customer charge unset (no derived margin)", () => {
    const base = generateDemoData(NOW);
    const party = ROLES.broker.persona.party;
    const load = base.loads.find((l) => l.postedBy === party && l.customer !== party && (l.status === "open" || l.status === "quoted") && base.quotes.some((q) => q.loadId === l.id && q.status === "pending"));
    const quote = base.quotes.find((q) => q.loadId === load?.id && q.status === "pending");
    if (!load || !quote) throw new Error("no brokered awardable load");
    const s = apply(base, "broker", { type: "acceptQuote", quoteId: quote.id }).state;
    const job = s.jobs.find((j) => j.loadId === load.id);
    expect(job).toMatchObject({ valuePence: quote.amountPence, chargePence: null, chargeSource: null });
    // Only the broker can set it, and then it is labelled as entered.
    expect(apply(s, "customer", { type: "setCharge", jobId: job?.id ?? "", chargePence: 100_000 }).error).not.toBeNull();
    const priced = apply(s, "broker", { type: "setCharge", jobId: job?.id ?? "", chargePence: 123_400 }).state;
    expect(priced.jobs.find((j) => j.id === job?.id)).toMatchObject({ chargePence: 123_400, chargeSource: "entered" });
  });

  it("charges the shipper the carrier price on a direct booking", () => {
    const base = generateDemoData(NOW);
    const party = ROLES.customer.persona.party;
    const load = base.loads.find((l) => l.postedBy === party && (l.status === "open" || l.status === "quoted") && base.quotes.some((q) => q.loadId === l.id && q.status === "pending"));
    const quote = base.quotes.find((q) => q.loadId === load?.id && q.status === "pending");
    if (!quote) throw new Error("no awardable load");
    const job = apply(base, "customer", { type: "acceptQuote", quoteId: quote.id }).state.jobs.find((j) => j.loadId === load?.id);
    expect(job).toMatchObject({ chargePence: quote.amountPence, chargeSource: "direct" });
  });

  it("requires the real document expiry on resubmission", () => {
    const base = generateDemoData(NOW);
    const doc = base.documents.find((d) => d.ownerParty === ROLES.company_admin.persona.party && d.status === "expired");
    if (!doc) throw new Error("no expired carrier document");
    expect(apply(base, "company_admin", { type: "resubmitDocument", id: doc.id, expiresAt: "" }).error).toMatch(/expiry/);
    expect(apply(base, "company_admin", { type: "resubmitDocument", id: doc.id, expiresAt: "2026-01-01T00:00:00Z" }).error).toMatch(/expiry/);
    const ok = apply(base, "company_admin", { type: "resubmitDocument", id: doc.id, expiresAt: "2027-09-30T23:59:59.000Z" }).state;
    expect(ok.documents.find((d) => d.id === doc.id)?.expiresAt).toBe("2027-09-30T23:59:59.000Z");
  });

  it("allocates load references in the store and rejects a repeated submission", () => {
    const base = generateDemoData(NOW);
    const template = base.loads.find((l) => l.postedBy === ROLES.customer.persona.party);
    if (!template) throw new Error("no customer load");
    const load = { ...template, id: "load_new_x", reference: "pending", requestId: "req-1", status: "open" as const };
    const first = apply(base, "customer", { type: "postLoad", load });
    expect(first.error).toBeNull();
    expect(first.state.loads[0].reference).toMatch(/^XD-L\d{5}$/);
    expect(apply(first.state, "customer", { type: "postLoad", load: { ...load, id: "load_new_y" } }).error).toMatch(/already been posted/);
  });
});

describe("job list groupings", () => {
  it("never groups POD-outstanding, partial or failed jobs as completed", async () => {
    const { JOB_FILTER_TEST } = await import("./job-filters.ts");
    const data = generateDemoData(NOW);
    const completed = data.jobs.filter(JOB_FILTER_TEST.completed);
    expect(completed.every((j) => j.status === "delivered")).toBe(true);
    const podDue = data.jobs.filter((j) => j.status === "pod_pending");
    expect(podDue.length).toBeGreaterThan(0);
    expect(podDue.every((j) => JOB_FILTER_TEST.active(j) && !JOB_FILTER_TEST.completed(j))).toBe(true);
    expect(data.jobs.filter((j) => j.status === "partially_delivered").every((j) => JOB_FILTER_TEST.cancelled(j))).toBe(true);
  });
});

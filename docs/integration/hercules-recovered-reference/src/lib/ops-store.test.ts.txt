import { describe, expect, it } from "vitest";
import { generateDemoData } from "./demo/generate.ts";
import type { Job, OpsData } from "@/domain/types.ts";
import { findConflicts } from "@/domain/diary.ts";
import { checkCommand, opsReducer, type OpsAction, type OpsCommand } from "@/domain/ops-store.ts";
import { ROLES, type Role } from "@/domain/roles.ts";
import { scopeData } from "@/domain/scope.ts";
import { vatFor } from "@/domain/assumptions.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const AT = new Date(NOW).toISOString();
const fresh = () => generateDemoData(NOW);
const act = (role: Role, cmd: OpsCommand): OpsAction => ({ ...cmd, actor: ROLES[role].persona, at: AT }) as OpsAction;
const apply = (state: OpsData, role: Role, cmd: OpsCommand) => ({ error: checkCommand(state, act(role, cmd)), state: opsReducer(state, act(role, cmd)) });

/** A pending quote on a load the persona posted, so the persona can award it. */
function awardable(state: OpsData, role: Role) {
  const party = ROLES[role].persona.party;
  const load = state.loads.find((l) => l.postedBy === party && (l.status === "open" || l.status === "quoted") && state.quotes.some((q) => q.loadId === l.id && q.status === "pending"));
  if (!load) throw new Error(`No awardable load for ${role}`);
  const quote = state.quotes.find((q) => q.loadId === load.id && q.status === "pending");
  if (!quote) throw new Error("No pending quote");
  return { load, quote };
}

describe("demo data", () => {
  it("is deterministic for the same anchor time", () => {
    expect(JSON.stringify(fresh())).toBe(JSON.stringify(fresh()));
  });

  it("computes VAT on every invoice from its (unconfirmed) tax code, in whole pence", () => {
    for (const inv of fresh().invoices) {
      expect(inv.vatPence).toBe(vatFor(inv.netPence, inv.taxCode));
      expect(Number.isInteger(inv.vatPence)).toBe(true);
    }
  });
});

describe("award and booking", () => {
  it("creates exactly one booking offer awaiting the carrier and declines the other quotes", () => {
    const s0 = fresh();
    const { load, quote } = awardable(s0, "customer");
    const { error, state } = apply(s0, "customer", { type: "acceptQuote", quoteId: quote.id });
    expect(error).toBeNull();
    const jobs = state.jobs.filter((j) => j.loadId === load.id);
    expect(jobs).toHaveLength(1);
    // Award is not a booking until the carrier accepts the offer (XDrive main job_booking_offers).
    expect(jobs[0].status).toBe("offer_pending");
    expect(jobs[0].driverId).toBeNull();
    expect(state.quotes.filter((q) => q.loadId === load.id && q.status === "pending")).toHaveLength(0);
  });

  it("denies a second award on the same load", () => {
    const s0 = fresh();
    const { load, quote } = awardable(s0, "customer");
    const s1 = apply(s0, "customer", { type: "acceptQuote", quoteId: quote.id }).state;
    const other = s0.quotes.find((q) => q.loadId === load.id && q.id !== quote.id);
    const retry = apply(s1, "customer", { type: "acceptQuote", quoteId: other?.id ?? quote.id });
    expect(retry.error).not.toBeNull();
    expect(retry.state.jobs.filter((j) => j.loadId === load.id)).toHaveLength(1);
    expect(retry.state.audit[0].outcome).toBe("denied");
  });

  it("does not let a company award another company's load", () => {
    const s0 = fresh();
    const { quote } = awardable(s0, "customer");
    expect(apply(s0, "broker", { type: "acceptQuote", quoteId: quote.id }).error).toMatch(/posted this load/);
  });
});

describe("permissions and transitions", () => {
  const driverJob = (s: OpsData) => {
    const j = s.jobs.find((x) => x.driverId === ROLES.company_driver.persona.driverId && x.status === "accepted") ?? s.jobs.find((x) => x.driverId === ROLES.company_driver.persona.driverId && !["delivered", "cancelled", "partially_delivered", "failed_delivery", "failed_collection"].includes(x.status));
    if (!j) throw new Error("No job for the company driver");
    return j;
  };

  it("company drivers cannot cancel jobs", () => {
    const s0 = fresh();
    const j = driverJob(s0);
    expect(apply(s0, "company_driver", { type: "setJobStatus", jobId: j.id, status: "cancelled" }).error).not.toBeNull();
  });

  it("rejects an invalid lifecycle jump", () => {
    const s0 = fresh();
    const j = s0.jobs.find((x) => x.status === "awaiting_driver");
    if (!j) throw new Error("No awaiting job");
    const { error, state } = apply(s0, "company_admin", { type: "setJobStatus", jobId: j.id, status: "delivered" });
    expect(error).not.toBeNull();
    expect(state.jobs.find((x) => x.id === j.id)?.status).toBe("awaiting_driver");
  });
});

describe("invoicing", () => {
  const liveCarrierJob = (s: OpsData) => s.jobs.find((j) => j.carrier === ROLES.company_admin.persona.party && j.status === "in_transit");

  it("blocks invoicing before delivery and POD", () => {
    const s0 = fresh();
    const j = liveCarrierJob(s0);
    if (!j) throw new Error("No live carrier job");
    expect(apply(s0, "company_admin", { type: "createInvoice", jobId: j.id }).error).toMatch(/after delivery/);
  });

  it("denies a duplicate invoice for the same job and issuer", () => {
    const s0 = fresh();
    const existing = s0.invoices.find((i) => i.issuer === ROLES.company_admin.persona.party && i.status !== "credited");
    if (!existing) throw new Error("No existing carrier invoice");
    expect(apply(s0, "company_admin", { type: "createInvoice", jobId: existing.jobId }).error).toMatch(/already exists/);
  });
});

describe("tenant isolation", () => {
  it("customers only see quotes on their own loads", () => {
    const all = fresh();
    const actor = ROLES.customer.persona;
    const scoped = scopeData(all, actor);
    const own = new Set(all.loads.filter((l) => l.postedBy === actor.party).map((l) => l.id));
    expect(scoped.quotes.length).toBeGreaterThan(0);
    expect(scoped.quotes.every((q) => own.has(q.loadId))).toBe(true);
  });

  it("company drivers see only their own jobs and no invoices", () => {
    const actor = ROLES.company_driver.persona;
    const scoped = scopeData(fresh(), actor);
    expect(scoped.jobs.every((j) => j.driverId === actor.driverId)).toBe(true);
    expect(scoped.invoices).toHaveLength(0);
  });
});

describe("diary conflicts", () => {
  const base = fresh().jobs[0];
  const mk = (id: string, start: string, end: string, driverId: string | null): Job => ({ ...base, id, reference: id, status: "accepted", driverId, vehicleId: null, collectionAt: start, deliveryAt: end, etaAt: end });

  it("flags overlapping bookings for the same driver", () => {
    const c = findConflicts([mk("a", "2026-12-07T08:00:00Z", "2026-12-07T12:00:00Z", "d1"), mk("b", "2026-12-07T11:00:00Z", "2026-12-07T15:00:00Z", "d1")]);
    expect(c.size).toBe(2);
  });

  it("ignores back-to-back bookings and different drivers", () => {
    const c = findConflicts([
      mk("a", "2026-12-07T08:00:00Z", "2026-12-07T12:00:00Z", "d1"),
      mk("b", "2026-12-07T12:00:00Z", "2026-12-07T15:00:00Z", "d1"),
      mk("c", "2026-12-07T09:00:00Z", "2026-12-07T13:00:00Z", "d2"),
    ]);
    expect(c.size).toBe(0);
  });
});

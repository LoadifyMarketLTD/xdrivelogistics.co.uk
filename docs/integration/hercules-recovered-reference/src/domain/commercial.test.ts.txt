import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { ASSUMPTIONS, vatFor } from "./assumptions.ts";
import { buyerRisk, buyerRiskBlock, dueDateFor, paymentBlock } from "./commercial.ts";
import { checkCommand, opsReducer, type OpsAction, type OpsCommand } from "./ops-store.ts";
import { ROLES, type Role } from "./roles.ts";
import type { EvidenceItem, Invoice, Job, Load, OpsData } from "./types.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const AT = new Date(NOW).toISOString();
const DAY = 86_400_000;
const act = (role: Role, cmd: OpsCommand): OpsAction => ({ ...cmd, actor: ROLES[role].persona, at: AT }) as OpsAction;
const apply = (state: OpsData, role: Role, cmd: OpsCommand) => ({ error: checkCommand(state, act(role, cmd)), state: opsReducer(state, act(role, cmd)) });
const photo: EvidenceItem = { kind: "photo", ref: "blob:c1", mimeType: "image/jpeg", bytes: 40_000, capturedAt: AT, persisted: false };

/** The customer persona awards one of its loads to a company-admin carrier quote. */
function awardToCarrier(): { state: OpsData; job: Job; load: Load } {
  const base = generateDemoData(NOW);
  const customer = ROLES.customer.persona.party;
  const carrier = ROLES.company_admin.persona.party;
  const load = base.loads.find((l) => l.postedBy === customer && (l.status === "open" || l.status === "quoted"));
  if (!load) throw new Error("no open customer load");
  const quoted = apply(base, "company_admin", { type: "submitQuote", loadId: load.id, amountPence: 45_000, note: "" });
  if (quoted.error) throw new Error(quoted.error);
  const quote = quoted.state.quotes.find((q) => q.loadId === load.id && q.carrier === carrier && q.status === "pending");
  if (!quote) throw new Error("quote missing");
  const awarded = apply(quoted.state, "customer", { type: "acceptQuote", quoteId: quote.id });
  if (awarded.error) throw new Error(awarded.error);
  const job = awarded.state.jobs.find((j) => j.loadId === load.id);
  if (!job) throw new Error("job missing");
  return { state: awarded.state, job, load };
}

describe("carrier acceptance of booking offers", () => {
  it("holds an awarded job as an offer until the carrier accepts", () => {
    const { state, job } = awardToCarrier();
    expect(job.status).toBe("offer_pending");
    // No driver can be assigned before the carrier accepts.
    expect(apply(state, "company_admin", { type: "assignDriver", jobId: job.id, driverId: ROLES.company_driver.persona.driverId ?? "" }).error).toMatch(/before they accept/);
    const accepted = apply(state, "company_admin", { type: "respondToOffer", jobId: job.id, accept: true });
    expect(accepted.error).toBeNull();
    const j = accepted.state.jobs.find((x) => x.id === job.id);
    expect(j?.status).toBe("awaiting_driver");
    expect(j?.events.at(-1)).toMatchObject({ kind: "offer_accepted", source: "recorded" });
  });

  it("lets only the carrier's accountable roles answer, once", () => {
    const { state, job } = awardToCarrier();
    expect(apply(state, "dispatcher", { type: "respondToOffer", jobId: job.id, accept: true }).error).toMatch(/cannot accept/);
    expect(apply(state, "owner_driver", { type: "respondToOffer", jobId: job.id, accept: true }).error).toMatch(/another company/);
    const once = apply(state, "company_admin", { type: "respondToOffer", jobId: job.id, accept: true }).state;
    expect(apply(once, "company_admin", { type: "respondToOffer", jobId: job.id, accept: true }).error).toMatch(/already been answered/);
  });

  it("returns a declined offer's load to the exchange with a recorded reason", () => {
    const { state, job, load } = awardToCarrier();
    expect(apply(state, "company_admin", { type: "respondToOffer", jobId: job.id, accept: false, reason: "" }).error).toMatch(/reason/);
    const s = apply(state, "company_admin", { type: "respondToOffer", jobId: job.id, accept: false, reason: "No vehicle available that day" }).state;
    expect(s.jobs.find((j) => j.id === job.id)).toMatchObject({ status: "cancelled" });
    expect(s.loads.find((l) => l.id === load.id)?.status).toBe("open");
    expect(s.quotes.find((q) => q.loadId === load.id && q.carrier === job.carrier)?.status).toBe("withdrawn");
    // The load can be awarded again; the declined booking stays on record.
    const requote = apply(s, "owner_driver", { type: "submitQuote", loadId: load.id, amountPence: 47_000, note: "" }).state;
    const q2 = requote.quotes.find((q) => q.loadId === load.id && q.carrier === ROLES.owner_driver.persona.party && q.status === "pending");
    const re = apply(requote, "customer", { type: "acceptQuote", quoteId: q2?.id ?? "" });
    expect(re.error).toBeNull();
    expect(re.state.jobs.filter((j) => j.loadId === load.id)).toHaveLength(2);
  });
});

describe("collection evidence before Loaded", () => {
  const atCollection = () => {
    const base = generateDemoData(NOW);
    const party = ROLES.owner_driver.persona.party;
    const job = base.jobs.find((j) => j.carrier === party && j.status === "accepted") ?? base.jobs.find((j) => j.carrier === party && j.driverId);
    if (!job) throw new Error("no owner-driver job");
    const ready: Job = { ...job, status: "at_collection", collectionPhotos: [] };
    return { state: { ...base, jobs: base.jobs.map((j) => (j.id === job.id ? ready : j)) }, jobId: job.id };
  };

  it("requires a collection photo before the goods can be marked loaded", () => {
    const { state, jobId } = atCollection();
    expect(apply(state, "owner_driver", { type: "setJobStatus", jobId, status: "collected" }).error).toMatch(/collection photo/);
    const withPhoto = apply(state, "owner_driver", { type: "addCollectionPhoto", jobId, photo });
    expect(withPhoto.error).toBeNull();
    expect(apply(withPhoto.state, "owner_driver", { type: "setJobStatus", jobId, status: "collected" }).error).toBeNull();
  });

  it("rejects non-image or falsely persisted collection evidence", () => {
    const { state, jobId } = atCollection();
    expect(apply(state, "owner_driver", { type: "addCollectionPhoto", jobId, photo: { ...photo, mimeType: "application/pdf" } }).error).toMatch(/images/);
    expect(apply(state, "owner_driver", { type: "addCollectionPhoto", jobId, photo: { ...photo, persisted: true } }).error).toMatch(/not connected/);
  });
});

describe("buyer risk controls (XDrive main 20260926181245)", () => {
  /** Strip a persona's demo clearance so it is a new buyer with no paid invoice. */
  const asNewBuyer = (party: string): OpsData => {
    const base = generateDemoData(NOW);
    return {
      ...base,
      companies: base.companies.map((c) => (c.name === party ? { ...c, riskOverride: null } : c)),
      invoices: base.invoices.filter((i) => i.customer !== party),
      jobs: base.jobs.filter((j) => j.bookedBy !== party),
      loads: base.loads.filter((l) => l.postedBy !== party),
    };
  };
  const party = ROLES.customer.persona.party;
  const template = generateDemoData(NOW).loads.find((l) => l.postedBy === party);
  if (!template) throw new Error("no customer load template");
  const post = (state: OpsData, n: number, budgetPence: number) =>
    apply(state, "customer", { type: "postLoad", load: { ...template, id: `risk_${n}`, requestId: `risk-req-${n}`, status: "open", budgetPence } });

  it("treats a buyer with no paid invoice as restricted, and one with a paid invoice as cleared", () => {
    const fresh = asNewBuyer(party);
    expect(buyerRisk(fresh, party)).toMatchObject({ mode: "restricted", basis: "new_buyer", activeCommitments: 0 });
    const paid: Invoice = { ...generateDemoData(NOW).invoices[0], id: "inv_paid", customer: party, status: "paid" };
    expect(buyerRisk({ ...fresh, invoices: [paid] }, party)).toMatchObject({ mode: "cleared", basis: "payment_history", limits: null });
  });

  it("caps a new buyer at 3 active commitments on publish", () => {
    let s = asNewBuyer(party);
    for (let n = 0; n < 3; n++) {
      const r = post(s, n, 30_000);
      expect(r.error).toBeNull();
      s = r.state;
    }
    expect(post(s, 3, 30_000).error).toMatch(/at most 3 active/);
  });

  it("caps a new buyer's exposure at £2,500, and lets drafts through", () => {
    const s = asNewBuyer(party);
    expect(post(s, 0, 250_001).error).toMatch(/at most £2,500/);
    const draft = apply(s, "customer", { type: "postLoad", load: { ...template, id: "risk_d", requestId: "risk-d", status: "draft", budgetPence: 900_000 } });
    expect(draft.error).toBeNull();
    expect(apply(draft.state, "customer", { type: "publishDraft", loadId: "risk_d" }).error).toMatch(/at most £2,500/);
  });

  it("blocks a blocked buyer and allows only a Super Admin to review risk, with an audited reason", () => {
    const s = asNewBuyer(party);
    const co = s.companies.find((c) => c.name === party);
    if (!co) throw new Error("no company");
    expect(apply(s, "company_admin", { type: "setBuyerRisk", companyId: co.id, mode: "cleared", reason: "Trusted" }).error).not.toBeNull();
    expect(apply(s, "super_admin", { type: "setBuyerRisk", companyId: co.id, mode: "blocked", reason: "no" }).error).toMatch(/at least 5/);
    const blocked = apply(s, "super_admin", { type: "setBuyerRisk", companyId: co.id, mode: "blocked", reason: "Chargeback under investigation" }).state;
    expect(blocked.audit[0]).toMatchObject({ outcome: "success", role: "super_admin" });
    expect(buyerRiskBlock(blocked, party, 1, { newCommitment: true })).toMatch(/blocked/);
    expect(post(blocked, 0, 10_000).error).toMatch(/blocked/);
    const cleared = apply(blocked, "super_admin", { type: "setBuyerRisk", companyId: co.id, mode: "cleared", reason: "Investigation closed, account in good standing" }).state;
    expect(post(cleared, 0, 900_000).error).toBeNull();
  });
});

describe("invoice approval, terms and extension", () => {
  /** A delivered job invoiced and sent by the owner driver to its booker. */
  const sentInvoice = () => {
    const base = generateDemoData(NOW);
    const party = ROLES.owner_driver.persona.party;
    const job = base.jobs.find((j) => j.carrier === party && j.status === "delivered");
    if (!job) throw new Error("no owner-driver delivery");
    const pods = base.pods.map((p) => (p.jobId === job.id ? { ...p, status: "captured" as const } : p));
    const booked: Job = { ...job, bookedBy: ROLES.customer.persona.party, customer: ROLES.customer.persona.party, paymentTermsDays: 7 };
    // Start from no invoice on this job so the full issue → send → approve → pay path runs.
    const s0: OpsData = { ...base, pods, jobs: base.jobs.map((j) => (j.id === job.id ? booked : j)), invoices: base.invoices.filter((i) => i.jobId !== job.id) };
    const created = apply(s0, "owner_driver", { type: "createInvoice", jobId: job.id });
    if (created.error) throw new Error(created.error);
    const inv = created.state.invoices[0];
    const sent = apply(created.state, "owner_driver", { type: "sendInvoice", id: inv.id });
    if (sent.error) throw new Error(sent.error);
    return { state: sent.state, id: inv.id };
  };
  const inv = (s: OpsData, id: string) => s.invoices.find((i) => i.id === id) as Invoice;

  it("dates the invoice from the booking's payment terms when sent", () => {
    const { state, id } = sentInvoice();
    expect(inv(state, id).dueAt).toBe(dueDateFor(AT, 7));
    expect(inv(state, id).dueAt).toBe(new Date(NOW + 7 * DAY).toISOString());
  });

  it("refuses payment until the buyer approves the invoice", () => {
    const { state, id } = sentInvoice();
    expect(apply(state, "customer", { type: "payInvoice", id }).error).toMatch(/Approve the invoice/);
    expect(apply(state, "owner_driver", { type: "approveInvoice", id }).error).not.toBeNull();
    const approved = apply(state, "customer", { type: "approveInvoice", id });
    expect(approved.error).toBeNull();
    expect(inv(approved.state, id).approvedAt).toBe(AT);
    expect(apply(approved.state, "customer", { type: "approveInvoice", id }).error).toMatch(/already approved/);
    expect(apply(approved.state, "customer", { type: "payInvoice", id }).error).toBeNull();
  });

  it("grants the 15-day extension once only", () => {
    const { state, id } = sentInvoice();
    const before = Date.parse(inv(state, id).dueAt);
    const once = apply(state, "customer", { type: "extendInvoice", id });
    expect(once.error).toBeNull();
    expect(Date.parse(inv(once.state, id).dueAt) - before).toBe(ASSUMPTIONS.paymentExtensionDays.value * DAY);
    expect(apply(once.state, "customer", { type: "extendInvoice", id }).error).toMatch(/already been used/);
  });

  it("reports why an invoice is not payable", () => {
    const base = { ...generateDemoData(NOW).invoices[0], status: "sent" as const, approvedAt: null };
    expect(paymentBlock(base)).toMatch(/Approve/);
    expect(paymentBlock({ ...base, approvedAt: AT })).toBeNull();
    expect(paymentBlock({ ...base, status: "paid", approvedAt: AT })).toMatch(/not awaiting/);
  });
});

describe("VAT treatments (XDrive main lib/invoiceVat.ts)", () => {
  it("applies 20%, 5% and 0% in whole pence and rejects unknown treatments", () => {
    expect(vatFor(12_345, "standard")).toBe(2469);
    expect(vatFor(12_345, "reduced")).toBe(617);
    for (const code of ["zero_rated", "reverse_charge", "not_registered"]) expect(vatFor(12_345, code)).toBe(0);
    expect(() => vatFor(100, "UK_STANDARD")).toThrow(/Unknown/);
    expect(() => vatFor(100.5, "standard")).toThrow(/whole pence/);
  });
});

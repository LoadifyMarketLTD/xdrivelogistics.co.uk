import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { buildAnalytics } from "./analytics.ts";
import { ROLE_ORDER, ROLES, type Role } from "./roles.ts";
import { scopeData } from "./scope.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const all = generateDemoData(NOW);
const view = (role: Role) => {
  const actor = ROLES[role].persona;
  return { actor, data: scopeData(all, actor), a: buildAnalytics(scopeData(all, actor), actor, NOW) };
};

describe("tenant analytics scoping", () => {
  it("counts only jobs the tenant is party to, for every role", () => {
    for (const role of ROLE_ORDER) {
      const { a, data, actor } = view(role);
      const platform = buildAnalytics(all, ROLES.super_admin.persona, NOW);
      expect(a.totals.jobs).toBeLessThanOrEqual(platform.totals.jobs);
      for (const c of a.counterparties) {
        // Every counterparty comes from the tenant's own jobs, never from outside its scope.
        expect(data.jobs.some((j) => j.carrier === c.name || j.customer === c.name)).toBe(true);
      }
      if (role !== "super_admin") expect(a.totals.jobs).toBeLessThan(platform.totals.jobs);
      expect(actor.role).toBe(role);
    }
  });

  it("gives a carrier its own revenue: the agreed value of jobs it carried", () => {
    const { a, data } = view("company_admin");
    const mine = data.jobs.filter((j) => j.carrier === ROLES.company_admin.persona.party && ["delivered", "partially_delivered", "pod_pending"].includes(j.status));
    expect(a.totals.jobs).toBe(mine.length);
    expect(a.totals.valuePence).toBe(mine.reduce((s, j) => s + j.valuePence, 0));
    expect(a.valueLabel).toBe("Revenue earned");
  });

  it("gives a customer its spend and its carriers, with no quote win rate", () => {
    const { a } = view("customer");
    expect(a.valueLabel).toBe("Freight spend");
    expect(a.counterpartyLabel).toBe("Top carriers");
    expect(a.totals.quoteWinPct).toBeNull();
  });

  it("hides money from roles without finance access", () => {
    for (const role of ["fleet_manager", "dispatcher", "company_driver"] as const) {
      const { a } = view(role);
      expect(a.showMoney).toBe(false);
      expect(a.totals.valuePence).toBeNull();
      expect(a.weeks.every((w) => w.valuePence === null)).toBe(true);
      expect(a.lanes.every((l) => l.valuePence === null && l.avgRatePerMilePence === null)).toBe(true);
    }
  });

  it("never substitutes a derived price for an unpriced brokered job", () => {
    const { a, data } = view("broker");
    // Regression: the broker persona once booked no jobs at all, so its analytics were always empty.
    expect(a.totals.jobs).toBeGreaterThan(0);
    const party = ROLES.broker.persona.party;
    const done = data.jobs.filter((j) => j.bookedBy === party || j.customer === party).filter((j) => ["delivered", "partially_delivered", "pod_pending"].includes(j.status));
    expect(a.totals.valuePence).toBe(done.reduce((s, j) => s + (j.chargePence ?? 0), 0));
    expect(a.totals.unpricedJobs).toBe(done.filter((j) => j.chargePence === null).length);
  });

  it("reports on-time as unavailable, not zero, when nothing was delivered", () => {
    const empty = buildAnalytics({ ...all, jobs: [], quotes: [], loads: [] }, ROLES.owner_driver.persona, NOW);
    expect(empty.totals.onTimePct).toBeNull();
    expect(empty.totals.quoteWinPct).toBeNull();
    expect(empty.totals.jobs).toBe(0);
  });

  it("no longer ships network benchmark series in the tenant dataset", () => {
    const scoped = scopeData(all, ROLES.owner_driver.persona);
    expect(Object.keys(scoped)).not.toContain("weekly");
    expect(Object.keys(scoped)).not.toContain("lanes");
  });
});

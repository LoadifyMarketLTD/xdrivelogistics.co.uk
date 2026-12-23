import { SLOT_MS } from "./assumptions.ts";
import { can, type Actor } from "./roles.ts";
import type { Job, OpsData, VehicleType } from "./types.ts";

/**
 * Analytics computed only from the records a tenant can see (the output of
 * `scopeData`). No network-wide benchmark is ever mixed into a tenant's view:
 * a carrier sees what it carried, a buyer what it booked, the platform owner
 * everything. Money is omitted for roles without `finance.view`.
 */
export type AnalyticsPerspective = "carrier" | "customer" | "broker" | "platform";

export type WeekPoint = {
  /** Monday 00:00 UTC of the week, ISO. */
  week: string;
  /** Value of completed jobs collected that week; null when money is hidden. */
  valuePence: number | null;
  jobs: number;
  onTimePct: number | null;
  loadsPosted: number;
  quoteWinPct: number | null;
};

export type LaneStat = { lane: string; jobs: number; valuePence: number | null; avgRatePerMilePence: number | null; onTimePct: number | null };

export type TenantAnalytics = {
  perspective: AnalyticsPerspective;
  /** What the money figure means for this perspective. */
  valueLabel: string;
  showMoney: boolean;
  weeks: WeekPoint[];
  totals: { valuePence: number | null; jobs: number; onTimePct: number | null; quoteWinPct: number | null; loadsPosted: number; unpricedJobs: number };
  lanes: LaneStat[];
  /** Customers for a carrier or the platform, carriers for a buyer. */
  counterpartyLabel: string;
  counterparties: Array<{ name: string; valuePence: number | null; jobs: number }>;
  vehicleMix: Array<{ type: VehicleType; jobs: number; valuePence: number | null }>;
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** All drops resolved with at least one completed: the work was done. */
const COMPLETED: Job["status"][] = ["delivered", "partially_delivered", "pod_pending"];

export function perspectiveFor(actor: Actor): AnalyticsPerspective {
  if (actor.role === "super_admin") return "platform";
  if (actor.role === "customer") return "customer";
  if (actor.role === "broker") return "broker";
  return "carrier";
}

const VALUE_LABEL: Record<AnalyticsPerspective, string> = {
  carrier: "Revenue earned",
  customer: "Freight spend",
  broker: "Brokered revenue",
  platform: "Network booked value",
};

/** Money the tenant earned or spent on a job; null when no price exists yet (unpriced brokered job). */
function jobValue(job: Job, p: AnalyticsPerspective): number | null {
  if (p === "carrier" || p === "platform") return job.valuePence;
  return job.chargePence;
}

export function weekStart(ms: number): number {
  const d = new Date(ms);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return midnight - ((d.getUTCDay() + 6) % 7) * DAY;
}

/** Drops completed by their booked time (plus one slot), out of all resolved drops. */
function onTime(jobs: Job[]): number | null {
  let resolved = 0;
  let timely = 0;
  for (const j of jobs) {
    for (const s of j.stops) {
      if (s.kind !== "delivery" || s.status === "pending" || s.status === "arrived" || s.status === "cancelled") continue;
      resolved += 1;
      if (s.status === "completed" && s.outcomeAt && Date.parse(s.outcomeAt) <= Date.parse(s.at) + SLOT_MS) timely += 1;
    }
  }
  return resolved ? (timely / resolved) * 100 : null;
}

const sumOrNull = (values: Array<number | null>, show: boolean) => (show ? values.reduce<number>((a, v) => a + (v ?? 0), 0) : null);

export function buildAnalytics(data: OpsData, actor: Actor, anchor: number, weekCount = 4): TenantAnalytics {
  const perspective = perspectiveFor(actor);
  const showMoney = can(actor.role, "finance.view");
  const party = actor.party;
  const completed = data.jobs.filter((j) => COMPLETED.includes(j.status));
  const firstWeek = weekStart(anchor) - (weekCount - 1) * WEEK;
  const inRange = (iso: string) => Date.parse(iso) >= firstWeek && Date.parse(iso) < weekStart(anchor) + WEEK;
  const done = completed.filter((j) => inRange(j.collectionAt));
  const value = (j: Job) => jobValue(j, perspective);

  // Win rate is the carrier's own bids (platform: all bids). Buyers do not bid.
  const bids = data.quotes.filter((q) => (perspective === "platform" ? true : perspective === "carrier" && q.carrier === party));
  const winRate = (qs: typeof bids) => {
    const decided = qs.filter((q) => q.status === "accepted" || q.status === "declined");
    return decided.length ? (qs.filter((q) => q.status === "accepted").length / decided.length) * 100 : null;
  };
  const posted = data.loads.filter((l) => l.status !== "draft" && (perspective === "platform" || l.postedBy === party));

  const weeks: WeekPoint[] = Array.from({ length: weekCount }, (_, i) => {
    const from = firstWeek + i * WEEK;
    const within = (iso: string) => Date.parse(iso) >= from && Date.parse(iso) < from + WEEK;
    const jobs = done.filter((j) => within(j.collectionAt));
    return {
      week: new Date(from).toISOString(),
      valuePence: sumOrNull(jobs.map(value), showMoney),
      jobs: jobs.length,
      onTimePct: onTime(jobs),
      loadsPosted: posted.filter((l) => within(l.postedAt)).length,
      quoteWinPct: perspective === "carrier" || perspective === "platform" ? winRate(bids.filter((q) => within(q.submittedAt))) : null,
    };
  });

  const group = <K extends string>(key: (j: Job) => K) => {
    const m = new Map<K, Job[]>();
    for (const j of done) m.set(key(j), [...(m.get(key(j)) ?? []), j]);
    return m;
  };

  const lanes: LaneStat[] = [...group((j) => `${j.origin.city} → ${j.destination.city}`).entries()]
    .map(([lane, jobs]) => {
      const priced = jobs.filter((j) => value(j) !== null);
      const miles = priced.reduce((a, j) => a + j.distanceMiles, 0);
      const total = priced.reduce((a, j) => a + (value(j) ?? 0), 0);
      return { lane, jobs: jobs.length, valuePence: showMoney ? total : null, avgRatePerMilePence: showMoney && miles ? Math.round(total / miles) : null, onTimePct: onTime(jobs) };
    })
    .sort((a, b) => b.jobs - a.jobs);

  const buyer = perspective === "customer" || perspective === "broker";
  const counterparties = [...group((j) => (buyer ? j.carrier : j.customer)).entries()]
    .map(([name, jobs]) => ({ name, jobs: jobs.length, valuePence: sumOrNull(jobs.map(value), showMoney) }))
    .sort((a, b) => (b.valuePence ?? b.jobs) - (a.valuePence ?? a.jobs))
    .slice(0, 6);

  const vehicleMix = [...group((j) => j.vehicleType).entries()]
    .map(([type, jobs]) => ({ type, jobs: jobs.length, valuePence: sumOrNull(jobs.map(value), showMoney) }))
    .sort((a, b) => b.jobs - a.jobs);

  return {
    perspective,
    valueLabel: VALUE_LABEL[perspective],
    showMoney,
    weeks,
    totals: {
      valuePence: sumOrNull(done.map(value), showMoney),
      jobs: done.length,
      onTimePct: onTime(done),
      quoteWinPct: perspective === "carrier" || perspective === "platform" ? winRate(bids.filter((q) => inRange(q.submittedAt))) : null,
      loadsPosted: posted.filter((l) => inRange(l.postedAt)).length,
      unpricedJobs: done.filter((j) => value(j) === null).length,
    },
    lanes,
    counterpartyLabel: buyer ? "Top carriers" : "Top customers",
    counterparties,
    vehicleMix,
  };
}

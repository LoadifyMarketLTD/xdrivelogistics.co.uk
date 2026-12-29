import type { Job } from "./types.ts";

/** Statuses that occupy a driver and vehicle in the diary. */
export const SCHEDULED = new Set<Job["status"]>(["assigned", "accepted", "to_collection", "at_collection", "collected", "in_transit", "at_delivery", "delayed"]);

export type Interval = { id: string; start: number; end: number };

/** A job occupies its resource from collection to delivery (ETA when it runs late). */
export const jobInterval = (j: Job): Interval => ({
  id: j.id,
  start: Date.parse(j.collectionAt),
  end: Math.max(Date.parse(j.deliveryAt), Date.parse(j.etaAt)),
});

/**
 * Every overlapping pair in a set of half-open intervals [start, end).
 * Sweep line: sort by start, keep the set of intervals still open, and pair
 * each new interval with every open one. Catches nested intervals, several
 * simultaneous overlaps and one long booking spanning many short ones, which
 * an adjacent-only comparison misses. O(n log n + k) for k overlaps.
 */
export function overlappingPairs(intervals: Interval[]): Array<[string, string]> {
  const sorted = intervals.filter((i) => Number.isFinite(i.start) && Number.isFinite(i.end) && i.end > i.start).sort((a, b) => a.start - b.start || a.end - b.end);
  const open: Interval[] = [];
  const pairs: Array<[string, string]> = [];
  for (const cur of sorted) {
    // Back-to-back bookings (end === start) do not overlap.
    for (let k = open.length - 1; k >= 0; k--) if (open[k].end <= cur.start) open.splice(k, 1);
    for (const o of open) pairs.push([o.id, cur.id]);
    open.push(cur);
  }
  return pairs;
}

export type Conflict = { driverWith: string[]; vehicleWith: string[] };

/** Overlaps per job for the same driver or vehicle, by job id. */
export function findConflictDetails(jobs: Job[]): Map<string, Conflict> {
  const active = jobs.filter((j) => SCHEDULED.has(j.status));
  const ref = new Map(active.map((j) => [j.id, j.reference]));
  const out = new Map<string, Conflict>();
  const add = (id: string, other: string, key: keyof Conflict) => {
    const c = out.get(id) ?? { driverWith: [], vehicleWith: [] };
    const r = ref.get(other) ?? other;
    if (!c[key].includes(r)) c[key].push(r);
    out.set(id, c);
  };
  const byResource = (key: (j: Job) => string | null, kind: keyof Conflict) => {
    const groups = new Map<string, Interval[]>();
    for (const j of active) {
      const k = key(j);
      if (k === null) continue;
      groups.set(k, [...(groups.get(k) ?? []), jobInterval(j)]);
    }
    for (const list of groups.values())
      for (const [a, b] of overlappingPairs(list)) {
        add(a, b, kind);
        add(b, a, kind);
      }
  };
  byResource((j) => j.driverId, "driverWith");
  byResource((j) => j.vehicleId, "vehicleWith");
  return out;
}

/** Job id -> readable reason listing every conflicting booking. */
export function findConflicts(jobs: Job[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, c] of findConflictDetails(jobs)) {
    const parts = [
      c.driverWith.length ? `Driver double-booked with ${c.driverWith.join(", ")}` : "",
      c.vehicleWith.length ? `Vehicle double-booked with ${c.vehicleWith.join(", ")}` : "",
    ].filter(Boolean);
    out.set(id, parts.join(". "));
  }
  return out;
}

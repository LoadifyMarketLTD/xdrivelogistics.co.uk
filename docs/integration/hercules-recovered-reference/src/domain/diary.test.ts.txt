import { describe, expect, it } from "vitest";
import { findConflicts, overlappingPairs, type Interval } from "./diary.ts";
import type { Job } from "./types.ts";

const H = 3_600_000;
const iv = (id: string, s: number, e: number): Interval => ({ id, start: s * H, end: e * H });
const key = (pairs: Array<[string, string]>) => pairs.map((p) => [...p].sort().join("-")).sort();

describe("interval overlap (sweep line)", () => {
  it("detects a simple overlap", () => {
    expect(key(overlappingPairs([iv("a", 8, 12), iv("b", 11, 15)]))).toEqual(["a-b"]);
  });

  it("treats back-to-back bookings as free", () => {
    expect(overlappingPairs([iv("a", 8, 12), iv("b", 12, 15)])).toEqual([]);
  });

  it("detects a nested interval", () => {
    expect(key(overlappingPairs([iv("outer", 8, 18), iv("inner", 10, 11)]))).toEqual(["inner-outer"]);
  });

  it("detects one long booking overlapping several short ones that do not overlap each other", () => {
    // Adjacent-only comparison misses outer-c: after sorting, c is not next to outer.
    expect(key(overlappingPairs([iv("outer", 8, 20), iv("a", 9, 10), iv("b", 11, 12), iv("c", 13, 14)]))).toEqual(["a-outer", "b-outer", "c-outer"]);
  });

  it("detects multiple simultaneous conflicts", () => {
    expect(key(overlappingPairs([iv("a", 8, 12), iv("b", 9, 13), iv("c", 10, 14)]))).toEqual(["a-b", "a-c", "b-c"]);
  });

  it("is independent of input order", () => {
    const list = [iv("c", 13, 14), iv("outer", 8, 20), iv("b", 11, 12), iv("a", 9, 10)];
    expect(key(overlappingPairs(list))).toEqual(key(overlappingPairs([...list].reverse())));
  });

  it("ignores invalid or zero-length intervals", () => {
    expect(overlappingPairs([iv("a", 8, 8), { id: "b", start: Number.NaN, end: 5 }, iv("c", 7, 9)])).toEqual([]);
  });

  it("matches a brute-force check on random data", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let round = 0; round < 25; round++) {
      const list = Array.from({ length: 30 }, (_, i) => {
        const s = Math.floor(rnd() * 100);
        return iv(`j${i}`, s, s + 1 + Math.floor(rnd() * 20));
      });
      const brute: Array<[string, string]> = [];
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) if (list[a].start < list[b].end && list[b].start < list[a].end) brute.push([list[a].id, list[b].id]);
      expect(key(overlappingPairs(list))).toEqual(key(brute));
    }
  });
});

describe("findConflicts per resource", () => {
  const base = { reference: "", status: "accepted", vehicleId: null, etaAt: "" } as unknown as Job;
  const mk = (id: string, s: string, e: string, driverId: string | null, vehicleId: string | null = null): Job => ({ ...base, id, reference: id, driverId, vehicleId, collectionAt: s, deliveryAt: e, etaAt: e });

  it("lists every conflicting booking for a long job", () => {
    const c = findConflicts([
      mk("long", "2026-12-07T06:00:00Z", "2026-12-07T20:00:00Z", "d1"),
      mk("s1", "2026-12-07T07:00:00Z", "2026-12-07T08:00:00Z", "d1"),
      mk("s2", "2026-12-07T10:00:00Z", "2026-12-07T11:00:00Z", "d1"),
    ]);
    expect(c.get("long")).toBe("Driver double-booked with s1, s2");
    expect(c.get("s1")).toBe("Driver double-booked with long");
  });

  it("separates driver and vehicle conflicts and ignores other drivers", () => {
    const c = findConflicts([
      mk("a", "2026-12-07T08:00:00Z", "2026-12-07T12:00:00Z", "d1", "v1"),
      mk("b", "2026-12-07T09:00:00Z", "2026-12-07T10:00:00Z", "d2", "v1"),
      mk("c", "2026-12-07T09:00:00Z", "2026-12-07T10:00:00Z", "d3", "v2"),
    ]);
    expect(c.get("a")).toBe("Vehicle double-booked with b");
    expect(c.has("c")).toBe(false);
  });

  it("ignores finished or cancelled jobs", () => {
    const done = { ...mk("x", "2026-12-07T08:00:00Z", "2026-12-07T12:00:00Z", "d1"), status: "delivered" as const };
    expect(findConflicts([done, mk("y", "2026-12-07T09:00:00Z", "2026-12-07T10:00:00Z", "d1")]).size).toBe(0);
  });
});

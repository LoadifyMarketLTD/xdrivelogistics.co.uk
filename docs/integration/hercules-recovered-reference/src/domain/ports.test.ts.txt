import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { estimatedDistance, memoryReferenceAllocator, OSM_TILES, type DistanceProvider, type EvidenceStore, type ReferenceAllocator } from "./ports.ts";
import type { Place } from "./types.ts";

const LEEDS: Place = { city: "Leeds", region: "West Yorkshire", lat: 53.8008, lng: -1.5491 };
const LONDON: Place = { city: "London", region: "Greater London", lat: 51.5072, lng: -0.1276 };

/** Contract every DistanceProvider must satisfy, whichever adapter. */
function distanceContract(name: string, p: DistanceProvider) {
  describe(`DistanceProvider contract: ${name}`, () => {
    it("is symmetric and positive", () => {
      const ab = p.between(LEEDS, LONDON);
      expect(ab.miles).toBeGreaterThan(0);
      expect(p.between(LONDON, LEEDS).miles).toBe(ab.miles);
    });
    it("reports non-routed distances as estimated", () => {
      const d = p.between(LEEDS, LONDON);
      if (d.method !== "routed") expect(d.estimated).toBe(true);
    });
  });
}

/** Contract every ReferenceAllocator must satisfy. */
function allocatorContract(name: string, make: () => ReferenceAllocator) {
  describe(`ReferenceAllocator contract: ${name}`, () => {
    it("never repeats a reference, per kind", async () => {
      const a = make();
      const refs = await Promise.all(Array.from({ length: 50 }, () => a.next("job")));
      expect(new Set(refs).size).toBe(50);
    });
    it("uses the configured formats", async () => {
      const a = make();
      expect(await a.next("load")).toMatch(/^XD-L\d{5}$/);
      expect(await a.next("job")).toMatch(/^XD-J\d{5}$/);
      expect(await a.next("invoice")).toMatch(/^INV-\d{4}$/);
    });
  });
}

/** Contract every EvidenceStore must satisfy. Run here with a fake in-memory adapter. */
function evidenceContract(name: string, store: EvidenceStore, durable: boolean) {
  describe(`EvidenceStore contract: ${name}`, () => {
    it("returns metadata matching the file, and is honest about persistence", async () => {
      const item = await store.put("photo", new Blob(["abc"], { type: "image/jpeg" }), "2026-12-06T10:00:00.000Z");
      expect(item).toMatchObject({ kind: "photo", mimeType: "image/jpeg", bytes: 3, capturedAt: "2026-12-06T10:00:00.000Z", persisted: durable });
      expect(store.url(item)).toBeTypeOf("string");
    });
  });
}

distanceContract("estimated (prototype)", estimatedDistance);
allocatorContract("memory (prototype)", () => memoryReferenceAllocator());

const fakeStore: EvidenceStore = {
  put: (kind, file, capturedAt) => Promise.resolve({ kind, ref: `mem:${file.size}`, mimeType: file.type, bytes: file.size, capturedAt, persisted: false }),
  url: (i) => i.ref,
};
evidenceContract("in-memory fake", fakeStore, false);

describe("prototype adapters", () => {
  it("always labels prototype distances as estimated", () => {
    expect(estimatedDistance.between(LEEDS, LONDON)).toMatchObject({ estimated: true, method: "straight_line_scaled" });
  });

  it("continues after existing references, so no generated reference is reused", async () => {
    const data = generateDemoData(Date.UTC(2026, 11, 6, 10, 0));
    const a = memoryReferenceAllocator({ job: data.jobs.map((j) => j.reference), invoice: data.invoices.map((i) => i.number) });
    const job = await a.next("job");
    const inv = await a.next("invoice");
    expect(data.jobs.some((j) => j.reference === job)).toBe(false);
    expect(data.invoices.some((i) => i.number === inv)).toBe(false);
  });

  it("keeps the tile provider in configuration with attribution", () => {
    expect(OSM_TILES.url).toContain("{z}/{x}/{y}");
    expect(OSM_TILES.attribution).toContain("OpenStreetMap");
  });
});

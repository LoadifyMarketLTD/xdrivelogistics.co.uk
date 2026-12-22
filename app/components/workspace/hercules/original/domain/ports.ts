import type { EvidenceItem, OpsData, Place } from "./types.ts";

/**
 * Adapter contracts (ports). The domain layer depends only on these shapes.
 * The prototype ships in-memory adapters; XDrive's platform (Next.js +
 * Supabase) implements the same contracts. Nothing here talks to a network.
 */

/** Result of a write: the same shape for every adapter, never a thrown string. */
export type PortResult<T> = { ok: true; value: T } | { ok: false; code: "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "BAD_REQUEST"; message: string };

/**
 * System of record. Production: Supabase Postgres with RLS per tenant; every
 * command is authorised server-side and written with its audit entry in one
 * transaction. Prototype: the in-memory reducer (client demo authorisation).
 */
export type OpsRepository<Command> = {
  /** Tenant-scoped snapshot for the signed-in identity. Never the whole dataset unless the server says so. */
  load: () => Promise<OpsData>;
  /** Applies one command. Must be idempotent for commands carrying a request id. */
  execute: (command: Command) => Promise<PortResult<OpsData>>;
  /** Live updates (Supabase Realtime). Returns an unsubscribe function. */
  subscribe: (onChange: (data: OpsData) => void) => () => void;
};

/** Server-side, gap-tolerant, unique reference allocation (e.g. a Postgres sequence). */
export type ReferenceKind = "load" | "job" | "invoice";
export type ReferenceAllocator = { next: (kind: ReferenceKind) => Promise<string> };

/** Distance between places. `estimated: true` unless a routing provider calculated it. */
export type Distance = { miles: number; estimated: boolean; method: "straight_line_scaled" | "routed" };
export type DistanceProvider = { between: (a: Place, b: Place) => Distance };

/** Durable evidence storage. Production: a private Supabase Storage bucket with signed URLs. */
export type EvidenceStore = {
  /** Keeps a file and returns its metadata. `persisted` must be true only once the file is durably stored. */
  put: (kind: EvidenceItem["kind"], file: Blob, capturedAt: string) => Promise<EvidenceItem>;
  /** A URL the browser can display, or null when unavailable. */
  url: (item: EvidenceItem) => string | null;
};

/** Map tiles. Production chooses a provider and key; the prototype uses public OpenStreetMap tiles. */
export type TileConfig = { url: string; attribution: string; maxZoom: number; provider: string };

// ---------- Prototype adapters (pure, no network) ----------

/**
 * Straight-line (great-circle) miles scaled by 1.2 to approximate road
 * distance. Always reported as estimated: it is not a route.
 */
export const estimatedDistance: DistanceProvider = {
  between(a, b) {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    const miles = 3958.8 * 2 * Math.asin(Math.sqrt(h));
    return { miles: Math.max(8, Math.round(miles * 1.2)), estimated: true, method: "straight_line_scaled" };
  },
};

const FORMATS: Record<ReferenceKind, { prefix: string; width: number; floor: number }> = {
  load: { prefix: "XD-L", width: 5, floor: 48000 },
  job: { prefix: "XD-J", width: 5, floor: 30000 },
  invoice: { prefix: "INV-", width: 4, floor: 7800 },
};

/**
 * In-memory allocator seeded from existing references. Safe only within one
 * session; production must allocate on the server.
 */
export function memoryReferenceAllocator(existing: Partial<Record<ReferenceKind, string[]>> = {}): ReferenceAllocator {
  const last = Object.fromEntries(
    (Object.keys(FORMATS) as ReferenceKind[]).map((k) => [k, Math.max(FORMATS[k].floor, ...(existing[k] ?? []).map((r) => Number(r.replace(/\D/g, "")) || 0))]),
  ) as Record<ReferenceKind, number>;
  return {
    next(kind) {
      last[kind] += 1;
      const f = FORMATS[kind];
      return Promise.resolve(`${f.prefix}${String(last[kind]).padStart(f.width, "0")}`);
    },
  };
}

export const OSM_TILES: TileConfig = {
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
  provider: "OpenStreetMap (public tiles, fair-use policy; not for production volume)",
};

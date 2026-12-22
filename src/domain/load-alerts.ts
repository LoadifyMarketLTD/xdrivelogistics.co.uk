import type { Driver, LoadAlertPreferences, Load, Vehicle } from "./types.ts";

/**
 * Driver Load Alerts, ported from XDrive main (verified read-only at SHA 2c9b7a1):
 * - table driver_load_alert_preferences (migration 20260829193038)
 * - app/api/driver/load-alert-preferences/route.ts (validation and messages)
 * - fn_enqueue_driver_load_alerts_for_user (matching rules)
 * Pure functions: no framework, storage or clock access (the caller passes `now`).
 */

export const LOAD_ALERT_LIMITS = {
  radiusMiles: { min: 5, max: 300 },
  currentLocationMaxAgeMinutes: { min: 15, max: 360 },
  minimumBudgetGbpMax: 1_000_000,
  /** future_position window either side of the pickup time. */
  futureWindowHours: 48,
  /** A future position older than this is ignored. */
  futureStaleHours: 6,
} as const;

/** Column defaults of driver_load_alert_preferences. */
export const DEFAULT_LOAD_ALERT_PREFS: LoadAlertPreferences = {
  enabled: false,
  currentRadiusEnabled: true,
  homeOutcodeEnabled: false,
  homeOutcode: null,
  futurePositionEnabled: true,
  radiusMiles: 30,
  currentLocationMaxAgeMinutes: 120,
  requireVehicleMatch: true,
  minimumBudgetGbp: null,
  inAppEnabled: true,
  emailEnabled: false,
  pushEnabled: false,
};

export const LOAD_ALERT_ERRORS = {
  location: "Choose at least one matching location for Load Alerts.",
  channel: "Choose at least one notification channel for Load Alerts.",
  outcode: "Enter a valid UK outcode, for example BB1 or M1.",
} as const;

const OUTCODE = /^([A-Z]{1,2}\d[A-Z\d]?)$/;

export function normaliseOutcode(raw: string | null): string | null {
  const v = (raw ?? "").trim().toUpperCase().split(/\s+/)[0] ?? "";
  return v === "" ? null : v;
}

/** Server-side validation, same rules and messages as main's PUT handler. Returns normalised prefs or an error. */
export function validateLoadAlertPrefs(input: LoadAlertPreferences): { ok: true; prefs: LoadAlertPreferences } | { ok: false; error: string } {
  const L = LOAD_ALERT_LIMITS;
  const homeOutcode = normaliseOutcode(input.homeOutcode);
  if (!Number.isInteger(input.radiusMiles) || input.radiusMiles < L.radiusMiles.min || input.radiusMiles > L.radiusMiles.max) {
    return { ok: false, error: `Radius must be between ${L.radiusMiles.min} and ${L.radiusMiles.max} miles.` };
  }
  const age = input.currentLocationMaxAgeMinutes;
  if (!Number.isInteger(age) || age < L.currentLocationMaxAgeMinutes.min || age > L.currentLocationMaxAgeMinutes.max) {
    return { ok: false, error: `Location freshness must be between ${L.currentLocationMaxAgeMinutes.min} and ${L.currentLocationMaxAgeMinutes.max} minutes.` };
  }
  const budget = input.minimumBudgetGbp;
  if (budget !== null && (!Number.isFinite(budget) || budget < 0 || budget > L.minimumBudgetGbpMax)) {
    return { ok: false, error: `Minimum budget must be between £0 and £${L.minimumBudgetGbpMax.toLocaleString("en-GB")}.` };
  }
  if (homeOutcode !== null && (homeOutcode.length < 2 || homeOutcode.length > 8 || !OUTCODE.test(homeOutcode))) {
    return { ok: false, error: LOAD_ALERT_ERRORS.outcode };
  }
  if (input.homeOutcodeEnabled && homeOutcode === null) return { ok: false, error: LOAD_ALERT_ERRORS.outcode };
  if (input.enabled) {
    if (!input.currentRadiusEnabled && !input.homeOutcodeEnabled && !input.futurePositionEnabled) return { ok: false, error: LOAD_ALERT_ERRORS.location };
    if (!input.inAppEnabled && !input.emailEnabled && !input.pushEnabled) return { ok: false, error: LOAD_ALERT_ERRORS.channel };
  }
  return { ok: true, prefs: { ...input, homeOutcode } };
}

export type LoadAlertReason = "current_location" | "home_outcode" | "future_position";

export const REASON_LABEL: Record<LoadAlertReason, string> = {
  current_location: "Near your current location",
  home_outcode: "Collection in your home outcode",
  future_position: "Matches where you will be",
};

export type LoadAlertMatch = { loadId: string; reasons: LoadAlertReason[]; deadheadMiles: number | null };

type MatchInput = {
  driver: Driver;
  vehicle: Vehicle | undefined;
  loads: Load[];
  now: number;
  /** Road-miles estimate between two places (the DistanceProvider port). */
  miles: (a: Load["origin"], b: Driver["location"]) => number;
};

const HOUR = 3_600_000;

/** Which posted loads would raise an alert for this driver, and why. Empty when alerts are off. */
export function matchLoadAlerts({ driver, vehicle, loads, now, miles }: MatchInput): LoadAlertMatch[] {
  const p = driver.loadAlertPrefs;
  if (!p.enabled) return [];
  // Main: driver must be active and availability_status = 'available' (migration 20260925195000).
  if (driver.status !== "available") return [];
  const fresh = now - Date.parse(driver.gps.updatedAt) <= p.currentLocationMaxAgeMinutes * 60_000 && driver.gps.status !== "unavailable";
  const out: LoadAlertMatch[] = [];
  for (const load of loads) {
    if (load.status !== "open" && load.status !== "quoted") continue;
    if (Date.parse(load.collectionAt) < now) continue; // expired
    if (load.postedBy === driver.company) continue; // never alert on your own company's job
    const visible = load.visibility === "public" || (load.visibility === "direct" && load.audience === driver.company);
    if (!visible) continue;
    if (p.minimumBudgetGbp !== null && load.budgetPence < p.minimumBudgetGbp * 100) continue;
    if (p.requireVehicleMatch && vehicle && load.vehicleType !== vehicle.type) continue;

    const reasons: LoadAlertReason[] = [];
    const dead = miles(load.origin, driver.location);
    if (p.currentRadiusEnabled && fresh && dead <= p.radiusMiles) reasons.push("current_location");
    if (p.homeOutcodeEnabled && p.homeOutcode && load.origin.outcode === p.homeOutcode) reasons.push("home_outcode");
    if (p.futurePositionEnabled) {
      const pickup = Date.parse(load.collectionAt);
      const hit = driver.futurePositions.some(
        (f) =>
          f.outcode === load.origin.outcode &&
          Date.parse(f.at) >= now - LOAD_ALERT_LIMITS.futureStaleHours * HOUR &&
          Math.abs(Date.parse(f.at) - pickup) <= LOAD_ALERT_LIMITS.futureWindowHours * HOUR,
      );
      if (hit) reasons.push("future_position");
    }
    // One alert per load per recipient (main's unique index), whatever the number of reasons.
    if (reasons.length) out.push({ loadId: load.id, reasons, deadheadMiles: reasons.includes("current_location") ? dead : null });
  }
  return out;
}

/** Plain-language lines describing a driver's alert preferences, for read-only views. */
export function describeLoadAlertPrefs(p: LoadAlertPreferences): string[] {
  if (!p.enabled) return ["Load alerts are off"];
  const sources = [
    p.currentRadiusEnabled ? `within ${p.radiusMiles} mi of current location (fresh within ${p.currentLocationMaxAgeMinutes} min)` : null,
    p.homeOutcodeEnabled && p.homeOutcode ? `home outcode ${p.homeOutcode}` : null,
    p.futurePositionEnabled ? "future positions" : null,
  ].filter((x): x is string => x !== null);
  const channels = [p.inAppEnabled ? "In-app" : null, p.emailEnabled ? "Email" : null, p.pushEnabled ? "Push" : null].filter((x): x is string => x !== null);
  return [
    `Match: ${sources.join(", ")}`,
    `${p.requireVehicleMatch ? "Same vehicle category only" : "Any vehicle category"}${p.minimumBudgetGbp !== null ? ` · min budget £${p.minimumBudgetGbp}` : ""}`,
    `Notify by: ${channels.join(", ")}`,
  ];
}

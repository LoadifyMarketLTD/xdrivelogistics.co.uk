import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { roadMiles } from "@/lib/demo/places.ts";
import { DEFAULT_LOAD_ALERT_PREFS, LOAD_ALERT_ERRORS, matchLoadAlerts, validateLoadAlertPrefs } from "./load-alerts.ts";
import { checkCommand, opsReducer, type OpsAction, type OpsCommand } from "./ops-store.ts";
import { ROLES, type Role } from "./roles.ts";
import type { Driver, Load, LoadAlertPreferences } from "./types.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const H = 3_600_000;
const base = generateDemoData(NOW);
const driver0 = base.drivers.find((d) => d.id === ROLES.owner_driver.persona.driverId);
if (!driver0) throw new Error("owner driver missing");
const vehicle = base.vehicles.find((v) => v.id === driver0.vehicleId);
const on: LoadAlertPreferences = { ...DEFAULT_LOAD_ALERT_PREFS, enabled: true };

const driver = (prefs: Partial<LoadAlertPreferences>, extra: Partial<Driver> = {}): Driver => ({
  ...driver0,
  status: "available",
  gps: { ...driver0.gps, status: "live", updatedAt: new Date(NOW - 10 * 60_000).toISOString() },
  futurePositions: [],
  loadAlertPrefs: { ...on, ...prefs },
  ...extra,
});
const load = (over: Partial<Load>): Load => ({
  ...base.loads[0],
  id: "ld_t",
  status: "open",
  visibility: "public",
  audience: null,
  postedBy: "Halden Retail Group",
  origin: driver0.location,
  vehicleType: vehicle?.type ?? "SWB van",
  budgetPence: 30_000,
  collectionAt: new Date(NOW + 6 * H).toISOString(),
  ...over,
});
const match = (d: Driver, loads: Load[]) => matchLoadAlerts({ driver: d, vehicle, loads, now: NOW, miles: roadMiles });

describe("load alert preference validation (XDrive main PUT route)", () => {
  it("uses main's column defaults", () => {
    expect(DEFAULT_LOAD_ALERT_PREFS).toMatchObject({ enabled: false, radiusMiles: 30, currentLocationMaxAgeMinutes: 120, requireVehicleMatch: true, inAppEnabled: true, emailEnabled: false, pushEnabled: false });
  });

  it("requires a location source and a channel only when enabled", () => {
    const none = { currentRadiusEnabled: false, homeOutcodeEnabled: false, futurePositionEnabled: false };
    expect(validateLoadAlertPrefs({ ...on, ...none })).toEqual({ ok: false, error: LOAD_ALERT_ERRORS.location });
    expect(validateLoadAlertPrefs({ ...on, inAppEnabled: false })).toEqual({ ok: false, error: LOAD_ALERT_ERRORS.channel });
    expect(validateLoadAlertPrefs({ ...DEFAULT_LOAD_ALERT_PREFS, ...none, inAppEnabled: false }).ok).toBe(true);
  });

  it("enforces the radius, freshness and budget ranges", () => {
    for (const radiusMiles of [4, 301, 12.5]) expect(validateLoadAlertPrefs({ ...on, radiusMiles }).ok).toBe(false);
    for (const radiusMiles of [5, 300]) expect(validateLoadAlertPrefs({ ...on, radiusMiles }).ok).toBe(true);
    for (const currentLocationMaxAgeMinutes of [14, 361]) expect(validateLoadAlertPrefs({ ...on, currentLocationMaxAgeMinutes }).ok).toBe(false);
    expect(validateLoadAlertPrefs({ ...on, minimumBudgetGbp: -1 }).ok).toBe(false);
    expect(validateLoadAlertPrefs({ ...on, minimumBudgetGbp: 1_000_001 }).ok).toBe(false);
    expect(validateLoadAlertPrefs({ ...on, minimumBudgetGbp: 0 }).ok).toBe(true);
  });

  it("normalises and validates the home outcode", () => {
    expect(validateLoadAlertPrefs({ ...on, homeOutcodeEnabled: true, homeOutcode: " bb1 6aa" })).toEqual({ ok: true, prefs: { ...on, homeOutcodeEnabled: true, homeOutcode: "BB1" } });
    expect(validateLoadAlertPrefs({ ...on, homeOutcodeEnabled: true, homeOutcode: "123" })).toEqual({ ok: false, error: LOAD_ALERT_ERRORS.outcode });
    expect(validateLoadAlertPrefs({ ...on, homeOutcodeEnabled: true, homeOutcode: "" })).toEqual({ ok: false, error: LOAD_ALERT_ERRORS.outcode });
  });
});

describe("load alert matching (fn_enqueue_driver_load_alerts_for_user)", () => {
  it("matches a nearby fresh-location load and reports the reason", () => {
    expect(match(driver({}), [load({})])).toEqual([{ loadId: "ld_t", reasons: ["current_location"], deadheadMiles: 8 }]);
  });

  it("raises nothing when disabled or the driver is not available", () => {
    expect(match(driver({ enabled: false }), [load({})])).toEqual([]);
    expect(match(driver({}, { status: "on_job" }), [load({})])).toEqual([]);
  });

  it("ignores a stale location for the radius match", () => {
    const stale = driver({}, { gps: { ...driver0.gps, status: "stale", updatedAt: new Date(NOW - 121 * 60_000).toISOString() } });
    expect(match(stale, [load({})])).toEqual([]);
  });

  it("excludes own-company, expired, awarded, private group and others' direct loads", () => {
    const d = driver({});
    expect(match(d, [load({ postedBy: d.company })])).toEqual([]);
    expect(match(d, [load({ collectionAt: new Date(NOW - H).toISOString() })])).toEqual([]);
    expect(match(d, [load({ status: "awarded" })])).toEqual([]);
    expect(match(d, [load({ visibility: "private_group", audience: "Pennine Trusted Partners" })])).toEqual([]);
    expect(match(d, [load({ visibility: "direct", audience: "Someone Else Ltd" })])).toEqual([]);
    expect(match(d, [load({ visibility: "direct", audience: d.company })])).toHaveLength(1);
  });

  it("applies the minimum budget and vehicle match filters", () => {
    expect(match(driver({ minimumBudgetGbp: 301 }), [load({ budgetPence: 30_000 })])).toEqual([]);
    expect(match(driver({ minimumBudgetGbp: 300 }), [load({ budgetPence: 30_000 })])).toHaveLength(1);
    expect(match(driver({}), [load({ vehicleType: "Artic" })])).toEqual([]);
    expect(match(driver({ requireVehicleMatch: false }), [load({ vehicleType: "Artic" })])).toHaveLength(1);
  });

  it("matches the home outcode and a future position within 48 hours, one alert per load", () => {
    const far = { city: "Dover", region: "South East", outcode: "CT16", lat: 51.1279, lng: 1.3134 };
    const d = driver({ currentRadiusEnabled: false, homeOutcodeEnabled: true, homeOutcode: "CT16" }, { futurePositions: [{ id: "f", outcode: "CT16", at: new Date(NOW + 20 * H).toISOString() }] });
    expect(match(d, [load({ origin: far })])).toEqual([{ loadId: "ld_t", reasons: ["home_outcode", "future_position"], deadheadMiles: null }]);
    const outside = driver({ currentRadiusEnabled: false }, { futurePositions: [{ id: "f", outcode: "CT16", at: new Date(NOW + 60 * H).toISOString() }] });
    expect(match(outside, [load({ origin: far })])).toEqual([]);
  });
});

describe("saveLoadAlertPrefs command", () => {
  const act = (role: Role, cmd: OpsCommand): OpsAction => ({ ...cmd, actor: ROLES[role].persona, at: new Date(NOW).toISOString() }) as OpsAction;

  it("saves validated, normalised preferences for the driver's own row", () => {
    const cmd: OpsCommand = { type: "saveLoadAlertPrefs", driverId: driver0.id, prefs: { ...on, homeOutcodeEnabled: true, homeOutcode: "bb1" } };
    expect(checkCommand(base, act("owner_driver", cmd))).toBeNull();
    const next = opsReducer(base, act("owner_driver", cmd));
    expect(next.drivers.find((d) => d.id === driver0.id)?.loadAlertPrefs.homeOutcode).toBe("BB1");
  });

  it("rejects another person's row and invalid input with main's message", () => {
    expect(checkCommand(base, act("company_driver", { type: "saveLoadAlertPrefs", driverId: driver0.id, prefs: on }))).toBe("You can only change your own load alerts.");
    expect(checkCommand(base, act("owner_driver", { type: "saveLoadAlertPrefs", driverId: driver0.id, prefs: { ...on, inAppEnabled: false } }))).toBe(LOAD_ALERT_ERRORS.channel);
  });
});

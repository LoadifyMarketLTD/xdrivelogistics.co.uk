import { formatTime } from "../format.ts";
import { ASSUMPTIONS, vatFor } from "@/domain/assumptions.ts";
import { bookingFromLoad, makeEvent, roundToQuarter, SYSTEM_ACTOR, type EventActor } from "@/domain/booking.ts";
import { DEFAULT_LOAD_ALERT_PREFS } from "@/domain/load-alerts.ts";
import { deriveOutcome } from "@/domain/lifecycle.ts";
import { rulesFor } from "@/domain/compliance-rules.ts";
import {
  BROKER_PARTY,
  CARRIER_PARTY,
  CUSTOMER_PARTY,
  OWNER_DRIVER_PARTY,
  userIdForDriver,
} from "@/domain/roles.ts";
import { buildAudit, buildConversations, buildGroups, buildUsers } from "./generate-social.ts";
import { interpolate, roadMiles, UK_PLACES } from "./places.ts";
import { createRandom, type Random } from "./random.ts";
import type {
  AlertCategory,
  AlertSeverity,
  Company,
  ComplianceDocument,
  ComplianceStatus,
  Driver,
  DriverStatus,
  Invoice,
  InvoiceStatus,
  EvidenceItem,
  Job,
  JobEvent,
  JobEventKind,
  JobStatus,
  Load,
  LoadStatus,
  LoadVisibility,
  OpsAlert,
  OpsData,
  PalletType,
  Place,
  ProofOfDelivery,
  Quote,
  QuoteStatus,
  Stop,
  StopStatus,
  Vehicle,
  VehicleType,
} from "@/domain/types.ts";

const FIRST = ["Daniel", "James", "Amir", "Sophie", "Priya", "Tom", "Hassan", "Emma", "Ryan", "Zara", "Liam", "Olivia", "Kieran", "Aisha", "Callum", "Megan", "Imran", "Chloe", "Marek", "Harvey", "Bilal", "Grace", "Connor", "Nadia"];
const LAST = ["Hughes", "Walsh", "Khan", "Patel", "Turner", "Ahmed", "Clarke", "Murphy", "Evans", "Shah", "Wright", "Kowalski", "Bennett", "Hussain", "Doyle", "Price", "Ali", "Fletcher", "Morgan", "Begum"];
export const CARRIERS = [CARRIER_PARTY, "Redline Couriers", "Northway Haulage", "Swift Same-Day UK", "Ribble Valley Transport", "Midshires Freight", "Coastline Logistics", "Brightway Couriers", "Ironbridge Haulage"];
const OWNER_DRIVERS = [OWNER_DRIVER_PARTY, "Atlas Owner Drivers", "K. Shah Transport"];
export const BROKERS = [BROKER_PARTY, "Meridian Freight Brokerage"];
export const CUSTOMERS = [CUSTOMER_PARTY, "Northcote Manufacturing", "Vale Pharma Distribution", "Brookfield Furniture", "Kestrel Automotive Parts", "Orchard Foods Wholesale", "Mersey Print & Pack", "Linton Building Supplies", "Arden Medical Supplies", "Fenwick Electronics"];
const MAKES = ["Ford Transit", "Mercedes Sprinter", "Renault Master", "Iveco Daily", "DAF LF", "Volvo FL", "Scania R450", "Vauxhall Movano"];
export const VEHICLE_TYPES: VehicleType[] = ["Small van", "SWB van", "LWB van", "Luton", "7.5t rigid", "18t rigid", "Artic"];
export const PAYLOAD: Record<VehicleType, number> = ASSUMPTIONS.payloadKg.value;
/** Demo-only price generator inputs. Not XDrive rates. */
const RATE_PER_MILE: Record<VehicleType, number> = { "Small van": 95, "SWB van": 110, "LWB van": 125, Luton: 140, "7.5t rigid": 175, "18t rigid": 220, Artic: 260 };
const CARGO = ["Retail stock, boxed", "Machine parts on pallets", "Pharmaceutical supplies", "Flat-pack furniture", "Automotive components", "Chilled-ambient groceries", "Printed packaging", "Building materials", "Medical consumables", "Consumer electronics"];

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(roundToQuarter(ms)).toISOString();
const isoExact = (ms: number) => new Date(ms).toISOString();
const pad = (n: number, w = 4) => String(n).padStart(w, "0");
const phone = (r: Random) => `07${r.int(100, 999)} ${r.int(100000, 999999)}`;
const personName = (r: Random) => `${r.pick(FIRST)} ${r.pick(LAST)}`;

function plate(r: Random) {
  const L = "ABCDEFGHJKLMNOPRSTUVWXY";
  const l = () => L[r.int(0, L.length - 1)];
  return `${l()}${l()}${r.pick(["70", "21", "71", "22", "72", "23", "73", "24"])} ${l()}${l()}${l()}`;
}

function distinctPlaces(r: Random, n: number): Place[] {
  const out: Place[] = [];
  while (out.length < n) {
    const p = r.pick(UK_PLACES);
    if (!out.some((o) => o.city === p.city)) out.push(p);
  }
  return out;
}

/** Collection first, then one or more delivery drops, 15-minute aligned. */
function buildStops(r: Random, id: string, places: Place[], start: number): { stops: Stop[]; end: number; miles: number } {
  let t = start;
  let miles = 0;
  const stops = places.map((place, i): Stop => {
    if (i > 0) {
      const leg = roadMiles(places[i - 1], place);
      miles += leg;
      t += Math.ceil(leg / 45 + 0.5) * HOUR;
    }
    return {
      id: `${id}_s${i}`,
      kind: i === 0 ? "collection" : "delivery",
      place,
      at: iso(t),
      timing: i === 0 && r.chance(0.2) ? "asap" : r.chance(0.3) ? "on_time" : "by",
      contactName: personName(r),
      contactPhone: phone(r),
      reference: `${i === 0 ? "COL" : "DEL"}-${r.int(10000, 99999)}`,
      status: "pending",
      outcomeAt: null,
      outcomeReason: null,
    };
  });
  return { stops, end: t, miles };
}

function buildCompanies(r: Random, now: number): Company[] {
  const make = (name: string, type: Company["type"], i: number): Company => {
    const verification = i % 11 === 7 ? "pending" : i % 13 === 9 ? "restricted" : i % 17 === 15 ? "rejected" : "verified";
    return {
      id: `co_${i}`,
      name,
      type,
      verification,
      rejectionReason: verification === "rejected" ? "Goods in Transit certificate did not match company name" : null,
      region: r.pick(UK_PLACES).region,
      joinedAt: isoExact(now - r.int(20, 900) * DAY),
      rating: Math.round((4 + r.next()) * 10) / 10,
      plan: verification === "pending" ? "Trial" : "Membership",
      contactEmail: `ops@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
      companyNumber: String(r.int(10_000_000, 15_999_999)),
      riskOverride: null,
    };
  };
  const all: Array<[string, Company["type"]]> = [
    ...CARRIERS.map((n): [string, Company["type"]] => [n, "carrier"]),
    ...OWNER_DRIVERS.map((n): [string, Company["type"]] => [n, "owner_driver"]),
    ...BROKERS.map((n): [string, Company["type"]] => [n, "broker"]),
    ...CUSTOMERS.map((n): [string, Company["type"]] => [n, "customer"]),
  ];
  const companies = all.map(([n, t], i) => make(n, t, i));
  // Persona companies are always verified so every workspace is usable, and
  // carry a recorded "cleared" risk review (established accounts in the demo).
  const personas = [CARRIER_PARTY, OWNER_DRIVER_PARTY, BROKER_PARTY, CUSTOMER_PARTY];
  const cleared = { mode: "cleared" as const, reason: "Established trading account (demo record)", at: isoExact(now - 60 * DAY), by: "Platform Governance" };
  return companies.map((c) =>
    personas.includes(c.name) ? { ...c, verification: "verified" as const, rejectionReason: null, plan: "Membership" as const, riskOverride: cleared } : c,
  );
}

function driverCompany(i: number) {
  if (i === 1) return OWNER_DRIVER_PARTY;
  if (i === 0 || i % 4 === 0) return CARRIER_PARTY;
  if (i % 9 === 5) return OWNER_DRIVERS[1 + (i % 2)];
  return CARRIERS[1 + (i % (CARRIERS.length - 1))];
}

function buildFleet(r: Random, now: number): { vehicles: Vehicle[]; drivers: Driver[] } {
  const vehicles: Vehicle[] = [];
  const drivers: Driver[] = [];
  for (let i = 0; i < 28; i++) {
    const type = VEHICLE_TYPES[i % VEHICLE_TYPES.length];
    const company = driverCompany(i);
    const owner = OWNER_DRIVERS.includes(company);
    vehicles.push({
      id: `veh_${i}`,
      registration: plate(r),
      type,
      make: r.pick(MAKES),
      payloadKg: PAYLOAD[type],
      status: i === 22 || i === 25 ? "maintenance" : i === 19 || i === 26 ? "idle" : "active",
      motDue: isoExact(now + r.int(-5, 300) * DAY),
      serviceDue: isoExact(now + r.int(-3, 120) * DAY),
      mileage: r.int(18_000, 240_000),
      operator: company,
    });
    const name = i === 0 ? "Daniel Hughes" : i === 1 ? "James Walsh" : `${FIRST[(i + 2) % FIRST.length]} ${LAST[(i * 7 + 2) % LAST.length]}`;
    const home = r.pick(UK_PLACES);
    drivers.push({
      id: `drv_${i}`,
      name,
      company,
      kind: owner ? "owner" : "employed",
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@driver.example`,
      phone: phone(r),
      vehicleId: `veh_${i}`,
      status: "available",
      location: home,
      gps: { status: "live", updatedAt: isoExact(now - r.int(0, 3) * MIN), lat: home.lat, lng: home.lng },
      rating: Math.round((4 + r.next()) * 10) / 10,
      hoursToday: Math.round(r.next() * 90) / 10,
      jobsThisMonth: r.int(6, 42),
      weekAvailability: Array.from({ length: 7 }, (_, d) => (d >= 5 ? r.chance(0.35) : r.chance(0.85))),
      homeBase: home.city,
      preferences: { lanes: [`${home.city} → ${r.pick(UK_PLACES).city}`], maxRadiusMiles: r.pick([25, 50, 100, 200]), notifyBy: r.chance(0.5) ? ["Push", "Email"] : ["Push"] },
      // Same three random draws as before, in the same order, so the seeded dataset is unchanged.
      futurePositions: [
        { id: `fp_${i}_0`, outcode: r.pick(UK_PLACES).outcode ?? "M1", at: isoExact(now + (18 + ((i * 7) % 24)) * HOUR) },
        { id: `fp_${i}_1`, outcode: r.pick(UK_PLACES).outcode ?? "B1", at: isoExact(now + (40 + ((i * 5) % 24)) * HOUR) },
      ],
      loadAlertPrefs: { ...DEFAULT_LOAD_ALERT_PREFS, enabled: i % 3 !== 2, homeOutcodeEnabled: true, homeOutcode: home.outcode ?? null, emailEnabled: r.chance(0.5) },
    });
  }
  return { vehicles, drivers };
}

function postedByFor(r: Random, i: number): { postedBy: string; customer: string } {
  if (i === 34) return { postedBy: CUSTOMER_PARTY, customer: CUSTOMER_PARTY };
  if (i === 35) return { postedBy: OWNER_DRIVER_PARTY, customer: OWNER_DRIVER_PARTY };
  switch (i % 6) {
    case 0:
      return { postedBy: CUSTOMER_PARTY, customer: CUSTOMER_PARTY };
    case 1:
      return { postedBy: BROKER_PARTY, customer: r.pick(CUSTOMERS.slice(1)) };
    case 3:
      return { postedBy: BROKERS[1], customer: r.pick(CUSTOMERS.slice(1)) };
    case 5: {
      const carrier = i % 12 === 5 ? CARRIER_PARTY : OWNER_DRIVER_PARTY;
      return { postedBy: carrier, customer: carrier };
    }
    default: {
      const c = r.pick(CUSTOMERS.slice(1));
      return { postedBy: c, customer: c };
    }
  }
}

function buildLoads(r: Random, now: number): Load[] {
  const statuses: LoadStatus[] = ["open", "open", "quoted", "quoted", "quoted", "awarded", "expired"];
  return Array.from({ length: 36 }, (_, i) => {
    const drops = r.chance(0.25) ? r.int(2, 4) : 1;
    const places = distinctPlaces(r, drops + 1);
    const vehicleType = r.pick(VEHICLE_TYPES);
    const collection = now + r.int(2, 96) * HOUR;
    const { stops, end, miles } = buildStops(r, `load_${i}`, places, collection);
    const visibility: LoadVisibility = i % 9 === 4 ? "private_group" : i % 11 === 8 ? "direct" : "public";
    const { postedBy, customer } = postedByFor(r, i);
    return {
      id: `load_${i}`,
      reference: `XD-L${pad(48210 + i, 5)}`,
      postedBy,
      customer,
      origin: places[0],
      destination: places[places.length - 1],
      stops,
      collectionAt: stops[0].at,
      deliveryAt: iso(end),
      vehicleType,
      cargo: r.pick(CARGO),
      weightKg: Math.round((PAYLOAD[vehicleType] * (0.3 + r.next() * 0.65)) / 10) * 10,
      dimensions: `${r.pick([120, 240, 360, 480])} x ${r.pick([100, 120, 200])} x ${r.pick([90, 140, 180])} cm`,
      pallets: r.int(1, vehicleType === "Artic" ? 26 : 8),
      palletType: r.pick<PalletType>(["UK standard", "Euro", "Half", "None"]),
      stackable: r.chance(0.5),
      requirements: { tailLift: r.chance(0.35), forklift: r.chance(0.3), handball: r.chance(0.2) },
      distanceMiles: Math.max(8, Math.round(miles)),
      budgetPence: Math.round((miles * RATE_PER_MILE[vehicleType] * (0.9 + r.next() * 0.3) + 4500 + (drops - 1) * 2500) / 100) * 100,
      status: i >= 34 ? "draft" : statuses[i % statuses.length],
      visibility,
      audience: visibility === "private_group" ? "Pennine Trusted Partners" : visibility === "direct" ? OWNER_DRIVER_PARTY : null,
      visibilityGroupId: visibility === "private_group" ? "grp_0" : null,
      directTarget: visibility === "direct" ? { type: "exchange_member", company: OWNER_DRIVER_PARTY } : null,
      urgent: r.chance(0.2),
      postedAt: isoExact(now - r.int(1, 30) * HOUR),
      notes: r.pick(["Booking-in reference needed at delivery", "Fragile, strap securely", "Two-person delivery", "Collection from loading bay 4", "No special requirements"]),
      attachments: r.chance(0.3) ? ["Collection note.pdf"] : [],
    };
  });
}

const QUOTE_CARRIERS = [OWNER_DRIVER_PARTY, CARRIER_PARTY, ...CARRIERS.slice(1), ...OWNER_DRIVERS.slice(1)];

function buildQuotes(r: Random, loads: Load[], now: number): Quote[] {
  let awardIndex = 0;
  return loads
    .filter((l) => l.status === "quoted" || l.status === "awarded" || l.status === "expired")
    .flatMap((load, li) => {
      const n = r.int(2, 4);
      const carriers: string[] = [];
      const winner = load.status === "awarded" ? QUOTE_CARRIERS[awardIndex++ % QUOTE_CARRIERS.length] : null;
      if (winner) carriers.push(winner);
      // Persona carriers quote regularly so their workspaces have history.
      if (li % 2 === 0 && !carriers.includes(OWNER_DRIVER_PARTY) && load.postedBy !== OWNER_DRIVER_PARTY) carriers.push(OWNER_DRIVER_PARTY);
      if (li % 3 === 0 && !carriers.includes(CARRIER_PARTY) && load.postedBy !== CARRIER_PARTY) carriers.push(CARRIER_PARTY);
      while (carriers.length < n) {
        const c = r.pick(QUOTE_CARRIERS);
        if (!carriers.includes(c) && c !== load.postedBy) carriers.push(c);
      }
      return carriers.map((carrier, q): Quote => {
        let status: QuoteStatus = "pending";
        if (load.status === "awarded") status = q === 0 ? "accepted" : "declined";
        else if (load.status === "expired") status = "declined";
        else if (li % 5 === 4 && carrier === OWNER_DRIVER_PARTY) status = "withdrawn";
        return {
          id: `quote_${load.id}_${q}`,
          loadId: load.id,
          carrier,
          amountPence: Math.round((load.budgetPence * (0.85 + r.next() * 0.3)) / 100) * 100,
          submittedAt: isoExact(now - r.int(0, 20) * HOUR - r.int(0, 59) * MIN),
          status,
          carrierRating: Math.round((3.8 + r.next() * 1.2) * 10) / 10,
          note: r.pick(["Vehicle local to collection", "Can collect within 2 hours", "Includes tail-lift", "Driver already on lane", "Same-day dedicated"]),
        };
      });
    });
}

const LIVE: JobStatus[] = ["to_collection", "at_collection", "collected", "in_transit", "in_transit", "at_delivery", "delayed"];
const UPCOMING: JobStatus[] = ["awaiting_driver", "assigned", "accepted"];
const REACHED: JobStatus[] = ["assigned", "accepted", "to_collection", "at_collection", "collected", "in_transit"];

/**
 * Synthesised history for generated jobs. Every event is tagged
 * `demo_generated` so the UI never presents it as recorded activity.
 */
function jobEvents(job: Job, driver: Driver | null): JobEvent[] {
  const c = Date.parse(job.collectionAt);
  const at = (ms: number) => isoExact(ms);
  const company: EventActor = { id: `co:${job.carrier}`, name: job.carrier };
  const booker: EventActor = { id: `co:${job.bookedBy}`, name: job.bookedBy };
  const drv: EventActor = driver ? { id: userIdForDriver(driver.id), name: driver.name } : SYSTEM_ACTOR;
  const ev = (t: number, kind: JobEventKind, label: string, detail: string, by: EventActor, stopId?: string) => makeEvent(at(t), kind, label, detail, by, "demo_generated", stopId);
  const out: JobEvent[] = [
    ev(c - 26 * HOUR, "booking_created", "Booking created", `${job.bookedBy} booked ${job.carrier}`, booker),
    ev(c - 25 * HOUR, "offer_accepted", "Carrier accepted", `${job.carrier} accepted the booking offer`, company),
  ];
  const collectionFailed = job.status === "failed_collection";
  const onDeliveries = ["delayed", "at_delivery", "delivered", "pod_pending", "partially_delivered", "failed_delivery"].includes(job.status);
  // Furthest job-level step this job has evidence for.
  const reachedIdx = collectionFailed ? REACHED.indexOf("at_collection") : onDeliveries ? REACHED.indexOf("in_transit") : REACHED.indexOf(job.status);
  const steps: Array<[JobStatus, number, JobEventKind, string, string, EventActor]> = [
    ["assigned", c - 20 * HOUR, "driver_assigned", "Driver assigned", `${drv.name} allocated by ${job.carrier}`, company],
    ["accepted", c - 18 * HOUR, "driver_accepted", "Driver accepted", `${drv.name} accepted the job`, drv],
    ["to_collection", c - HOUR, "to_collection", "On my way to collection", `Heading to ${job.origin.city}`, drv],
    ["at_collection", c - 5 * MIN, "at_collection", "Arrived at collection", `Checked in at ${job.origin.city}`, drv],
    ["collected", c + 20 * MIN, "collected", "Loaded", `Goods loaded at ${job.origin.city}`, drv],
    ["in_transit", c + 30 * MIN, "in_transit", "On my way to delivery", `Heading to ${job.stops[1]?.place.city ?? job.destination.city}`, drv],
  ];
  steps.forEach(([s, t, kind, label, detail, by]) => {
    if (REACHED.indexOf(s) <= reachedIdx) out.push(ev(t, kind, label, detail, by));
  });
  if (collectionFailed) out.push(ev(c + 10 * MIN, "failed_collection", "Failed collection", job.stops[0].outcomeReason ?? "", drv));
  for (const s of job.stops.filter((x) => x.kind === "delivery")) {
    const t = Date.parse(s.outcomeAt ?? s.at);
    if (s.status === "arrived" || s.status === "completed" || s.status === "failed") out.push(ev(t - 10 * MIN, "stop_arrived", "Arrived at delivery", s.place.city, drv, s.id));
    if (s.status === "completed") out.push(ev(t, "stop_completed", "Drop completed", s.place.city, drv, s.id));
    if (s.status === "failed") out.push(ev(t, "stop_failed", "Delivery failed", `${s.place.city}: ${s.outcomeReason}`, drv, s.id));
    if (s.status === "skipped") out.push(ev(t, "stop_skipped", "Drop not delivered", `${s.place.city}: ${s.outcomeReason}`, drv, s.id));
  }
  if (job.status === "delayed") out.push(ev(c + (Date.parse(job.deliveryAt) - c) * 0.6, "delayed", "Delay reported", "Traffic incident, ETA revised", drv));
  if (job.status === "cancelled") out.push(ev(c - 4 * HOUR, "cancelled", "Cancelled", "Customer cancelled the booking", booker));
  return out.filter((e) => Date.parse(e.at) <= Date.parse(job.collectionAt) + 2 * DAY).sort((a, b) => a.at.localeCompare(b.at));
}

const FAIL_REASONS = ["Site closed on arrival", "Customer refused the goods", "No one available to receive"];

/**
 * Stop outcomes consistent with the job status. Terminal jobs get explicit
 * per-stop outcomes; the job outcome is then derived from them (see
 * `settleOutcomes`), never asserted.
 */
function stopStatuses(r: Random, stops: Stop[], status: JobStatus, progress: number, failDrops: boolean): Stop[] {
  const deliveries = stops.length - 1;
  return stops.map((s, i): Stop => {
    let st: Stop["status"] = "pending";
    let reason: string | null = null;
    const terminal = status === "delivered";
    if (i === 0) {
      if (status === "failed_collection") {
        st = "failed";
        reason = "Goods not ready at collection";
      } else if (status === "cancelled") st = "cancelled";
      else if (["collected", "in_transit", "delayed", "at_delivery"].includes(status) || terminal) st = "completed";
      else if (status === "at_collection") st = "arrived";
    } else if (status === "cancelled" || status === "failed_collection") {
      st = "cancelled";
      reason = status === "cancelled" ? "Booking cancelled" : "Collection failed";
    } else if (terminal) {
      // Failed group: a single drop fails outright; on multi-drop the first completes and the rest fail.
      if (failDrops && (deliveries === 1 || i > 1)) {
        st = "failed";
        reason = r.pick(FAIL_REASONS);
      } else st = "completed";
    } else if (status === "at_delivery") st = i === stops.length - 1 ? "arrived" : "completed";
    else if (["in_transit", "delayed"].includes(status) && deliveries > 1 && i / deliveries < progress) st = "completed";
    const resolved = st !== "pending";
    return { ...s, status: st, outcomeAt: resolved ? s.at : null, outcomeReason: reason };
  });
}

function buildJobs(r: Random, drivers: Driver[], vehicles: Vehicle[], now: number): Job[] {
  return Array.from({ length: 64 }, (_, i) => {
    const driver = drivers[i % drivers.length];
    const vehicle = vehicles.find((v) => v.id === driver.vehicleId) ?? vehicles[0];
    const drops = i % 5 === 2 ? r.int(2, 3) : 1;
    const places = distinctPlaces(r, drops + 1);
    const span = places.slice(1).reduce((m, p, k) => m + roadMiles(places[k], p), 0);
    const duration = Math.ceil(span / 42 + drops * 0.5) * HOUR;
    let status: JobStatus;
    let collection: number;
    let progress: number;
    if (i < 18) {
      status = LIVE[i % LIVE.length];
      const early = ["to_collection", "at_collection"].includes(status);
      progress = early ? 0 : status === "collected" ? 0.05 : status === "at_delivery" ? 1 : 0.2 + r.next() * 0.65;
      collection = status === "to_collection" ? now + r.int(1, 3) * HOUR : now - progress * duration - 20 * MIN;
    } else if (i < 32) {
      status = UPCOMING[i % UPCOMING.length];
      progress = 0;
      collection = now + r.int(3, 6 * 24) * HOUR;
    } else {
      // Outcome placeholder: "delivered" here means "drops resolved"; the real outcome is derived later.
      status = i % 15 === 0 ? "cancelled" : i === 47 ? "failed_collection" : "delivered";
      progress = status === "cancelled" ? 0 : 1;
      collection = now - r.int(1, 13) * DAY - r.int(0, 10) * HOUR;
    }
    const { stops, end, miles } = buildStops(r, `job_${i}`, places, collection);
    const delay = status === "delayed" ? r.int(35, 140) * MIN : 0;
    const brokered = i % 4 === 3;
    const failDrops = i % 23 === 10 || i === 42;
    const customer = CUSTOMERS[i % CUSTOMERS.length];
    const valuePence = Math.round((miles * RATE_PER_MILE[vehicle.type] * (0.95 + r.next() * 0.25) + 4000 + (drops - 1) * 2500) / 100) * 100;
    const assigned = status !== "awaiting_driver";
    const job: Job = {
      id: `job_${i}`,
      reference: `XD-J${pad(30120 + i, 5)}`,
      loadId: null,
      customer,
      // i % 4 === 3 is always odd, so rotate on i >> 2 or one broker would never book.
      bookedBy: brokered ? BROKERS[(i >> 2) % 2] : customer,
      carrier: driver.company,
      driverId: assigned ? driver.id : null,
      vehicleId: assigned ? vehicle.id : null,
      origin: places[0],
      destination: places[places.length - 1],
      stops: stopStatuses(r, stops, status, progress, failDrops),
      collectionAt: stops[0].at,
      deliveryAt: iso(end),
      etaAt: iso(end + delay),
      status,
      valuePence,
      // Brokered demo jobs: some charges are left for the broker to enter; the
      // rest are generated sample figures, labelled as such. No margin rule.
      chargePence: brokered ? (i % 8 === 7 ? null : Math.round((valuePence * (1.05 + r.next() * 0.2)) / 100) * 100) : valuePence,
      chargeSource: brokered ? (i % 8 === 7 ? null : "demo_generated") : "direct",
      distanceMiles: Math.max(8, Math.round(miles)),
      progress,
      vehicleType: vehicle.type,
      events: [],
      paymentTermsDays: ASSUMPTIONS.paymentTermOptions.value[i % ASSUMPTIONS.paymentTermOptions.value.length],
      // Jobs past Loaded carry generated collection photos (no image), labelled as generated.
      collectionPhotos: stops[0] && ["collected", "in_transit", "delayed", "at_delivery", "delivered"].includes(status) ? [demoEvidence("photo", stops[0].at)] : [],
    };
    return { ...job, events: jobEvents(job, assigned ? driver : null) };
  });
}

/** Awarded loads become bookings with the winning carrier; most are carrier-accepted, some still on offer. */
function bookingsFromAwards(loads: Load[], quotes: Quote[], drivers: Driver[], now: number): Job[] {
  const steps: JobStatus[] = ["offer_pending", "awaiting_driver", "assigned", "accepted"];
  return loads
    .filter((l) => l.status === "awarded")
    .flatMap((load, i) => {
      const quote = quotes.find((q) => q.loadId === load.id && q.status === "accepted");
      if (!quote) return [];
      const base = bookingFromLoad({
        load,
        quote,
        reference: `XD-J${pad(30300 + i, 5)}`,
        at: isoExact(now - (i + 2) * HOUR),
        brokered: BROKERS.includes(load.postedBy),
        by: { id: `co:${load.postedBy}`, name: load.postedBy },
        source: "demo_generated",
      });
      const driver = drivers.find((d) => d.company === quote.carrier);
      const status = driver ? steps[i % steps.length] : i % 2 === 0 ? "offer_pending" : "awaiting_driver";
      if (status === "offer_pending") return [base];
      const carrierOk = makeEvent(isoExact(now - (i + 1.5) * HOUR), "offer_accepted", "Carrier accepted", `${quote.carrier} accepted the booking offer`, { id: `co:${quote.carrier}`, name: quote.carrier }, "demo_generated");
      const accepted = { ...base, status: "awaiting_driver" as const, events: [...base.events, carrierOk] };
      if (status === "awaiting_driver" || !driver) return [accepted];
      const events: JobEvent[] = [...accepted.events, makeEvent(isoExact(now - HOUR), "driver_assigned", "Driver assigned", `${driver.name} allocated`, { id: `co:${quote.carrier}`, name: quote.carrier }, "demo_generated")];
      if (status === "accepted") events.push(makeEvent(isoExact(now - 30 * MIN), "driver_accepted", "Driver accepted", `${driver.name} accepted the job`, { id: userIdForDriver(driver.id), name: driver.name }, "demo_generated"));
      return [{ ...base, status, driverId: driver.id, vehicleId: driver.vehicleId, events }];
    });
}

function settleDrivers(drivers: Driver[], jobs: Job[], now: number): Driver[] {
  const rest: DriverStatus[] = ["available", "available", "on_break", "off_duty"];
  return drivers.map((d, i) => {
    const live = jobs.find((j) => j.driverId === d.id && LIVE.includes(j.status));
    if (live) {
      const [lat, lng] = interpolate(live.origin, live.destination, live.progress);
      const stale = i === 9;
      return {
        ...d,
        status: "on_job",
        location: live.progress > 0.5 ? live.destination : live.origin,
        gps: { status: stale ? "stale" : "live", updatedAt: isoExact(now - (stale ? 27 : 1) * MIN), lat, lng },
      };
    }
    const status = i === 22 || i === 25 ? "off_duty" : rest[i % rest.length];
    return {
      ...d,
      status,
      gps: status === "off_duty" ? { ...d.gps, status: "unavailable", updatedAt: isoExact(now - r2h(i) * HOUR) } : d.gps,
    };
  });
}
const r2h = (i: number) => 3 + (i % 9);

const demoEvidence = (kind: EvidenceItem["kind"], at: string): EvidenceItem => ({ kind, ref: null, mimeType: kind === "signature" ? "image/png" : "image/jpeg", bytes: 0, capturedAt: at, persisted: false });

/** One POD per completed delivery stop, on any job. Failed stops carry their reason, not a POD. */
function buildPods(r: Random, jobs: Job[], drivers: Driver[]): ProofOfDelivery[] {
  let n = 0;
  return jobs.flatMap((j) =>
    j.stops
      .filter((s) => s.kind === "delivery" && s.status === "completed")
      .map((s): ProofOfDelivery => {
        const k = n++;
        const status = k % 11 === 3 ? "disputed" : k % 7 === 2 ? "awaiting" : "captured";
        const captured = status !== "awaiting";
        const exception = status === "disputed" ? r.pick(["partial", "damaged"] as const) : "none";
        const at = s.outcomeAt ?? s.at;
        const driverUser = drivers.find((d) => d.id === j.driverId);
        return {
          id: `pod_${s.id}`,
          jobId: j.id,
          stopId: s.id,
          status,
          recipientName: captured ? personName(r) : null,
          capturedAt: captured ? at : null,
          capturedBy: captured && driverUser ? userIdForDriver(driverUser.id) : null,
          signature: captured ? demoEvidence("signature", at) : null,
          photos: captured ? Array.from({ length: r.int(1, 3) }, () => demoEvidence("photo", at)) : [],
          geo: captured ? { status: "demo_generated" } : { status: "not_requested" },
          source: "demo_generated",
          location: s.place,
          exception,
          note: exception === "partial" ? "Customer reports 1 pallet short" : exception === "damaged" ? "Packaging damage noted on signature" : status === "awaiting" ? "Driver upload pending" : "Delivered in full, no issues",
        };
      }),
  );
}

/** Job outcomes derived from stop outcomes and POD evidence, plus the matching history event. */
function settleOutcomes(jobs: Job[], pods: ProofOfDelivery[]): Job[] {
  return jobs.map((j) => {
    if (j.status !== "delivered") return j;
    const status = deriveOutcome(j, pods);
    const last = j.stops.filter((s) => s.kind === "delivery").reduce((m, s) => Math.max(m, Date.parse(s.outcomeAt ?? s.at)), 0);
    const outcome = status === "pod_pending" ? [] : [makeEvent(isoExact(last + MIN), "job_outcome", status === "delivered" ? "Delivered" : status === "partially_delivered" ? "Partially delivered" : "Delivery failed", "Outcome derived from stop results", SYSTEM_ACTOR, "demo_generated")];
    return { ...j, status, progress: 1, events: [...j.events, ...outcome] };
  });
}

function buildInvoices(jobs: Job[], pods: ProofOfDelivery[], now: number): Invoice[] {
  const rotation: InvoiceStatus[] = ["paid", "sent", "processing", "paid", "ready", "sent"];
  const invoices: Invoice[] = [];
  let n = 0;
  for (const j of jobs) {
    if (j.status !== "delivered") continue;
    const jp = pods.filter((p) => p.jobId === j.id);
    if (jp.length === 0 || jp.some((p) => p.status !== "captured")) continue;
    // Past events are capped just before "now": a job delivered yesterday must
    // not show an invoice, approval or payment dated in the future.
    const issued = Math.min(Date.parse(j.deliveryAt) + DAY, now - 2 * HOUR);
    const add = (issuer: string, customer: string, net: number, suffix: string) => {
      const i = n++;
      let status = rotation[i % rotation.length];
      if (status === "sent" && i % 4 === 1) status = "overdue";
      if (i === 9) status = "credited";
      // Paid and in-payment invoices were approved by the buyer first (payment gate).
      const approved = status === "paid" || status === "processing" || (status === "sent" && i % 3 === 0) || (status === "overdue" && i % 2 === 0);
      const terms = j.paymentTermsDays;
      invoices.push({
        id: `inv_${j.id}${suffix}`,
        number: `INV-${pad(7840 + i)}`,
        jobId: j.id,
        issuer,
        customer,
        currency: "GBP",
        netPence: net,
        vatPence: vatFor(net, ASSUMPTIONS.defaultTaxCode.value),
        taxCode: ASSUMPTIONS.defaultTaxCode.value,
        issuedAt: isoExact(status === "overdue" ? issued - 34 * DAY : issued),
        dueAt: isoExact(status === "overdue" ? now - ((i % 9) + 2) * DAY : issued + terms * DAY),
        paidAt: status === "paid" ? isoExact(Math.min(issued + 12 * DAY, now - 30 * MIN)) : null,
        status,
        approvedAt: approved ? isoExact(Math.min(issued + 2 * DAY, now - HOUR)) : null,
        extended: false,
        partial: false,
      });
    };
    add(j.carrier, j.bookedBy, j.valuePence, "");
    if (j.bookedBy !== j.customer && j.chargePence !== null) add(j.bookedBy, j.customer, j.chargePence, "_b");
  }
  return invoices;
}

function heaviest(types: VehicleType[]): VehicleType | null {
  return [...types].sort((a, b) => PAYLOAD[b] - PAYLOAD[a])[0] ?? null;
}

function buildDocuments(r: Random, companies: Company[], drivers: Driver[], vehicles: Vehicle[], now: number): ComplianceDocument[] {
  const docs: ComplianceDocument[] = [];
  const add = (entity: ComplianceDocument["entity"], entityId: string, entityName: string, ownerParty: string, type: string) => {
    const roll = r.next();
    const status: ComplianceStatus = roll < 0.06 ? "expired" : roll < 0.18 ? "expiring" : roll < 0.25 ? "in_review" : roll < 0.28 ? "rejected" : "valid";
    const days = status === "expired" ? -r.int(1, 40) : status === "expiring" ? r.int(2, 29) : r.int(45, 400);
    docs.push({
      id: `doc_${docs.length}`,
      entity,
      entityId,
      entityName,
      ownerParty,
      type,
      expiresAt: isoExact(now + days * DAY),
      status,
      uploadedAt: isoExact(now - r.int(1, 300) * DAY),
      rejectionReason: status === "rejected" ? r.pick(["Document illegible, please rescan", "Name does not match account", "Policy dates missing"]) : null,
    });
  };
  for (const c of companies.filter((co) => co.type === "carrier" || co.type === "owner_driver")) {
    const fleet = vehicles.filter((v) => v.operator === c.name).map((v) => v.type);
    for (const rule of rulesFor("company", heaviest(fleet), c.type === "owner_driver" ? "owner" : "employed")) add("company", c.id, c.name, c.name, rule.type);
  }
  for (const d of drivers.slice(0, 18)) {
    const v = vehicles.find((x) => x.id === d.vehicleId);
    for (const rule of rulesFor("driver", v?.type ?? null, d.kind)) add("driver", d.id, d.name, d.company, rule.type);
  }
  for (const v of vehicles.slice(0, 16)) for (const rule of rulesFor("vehicle", v.type, null)) add("vehicle", v.id, v.registration, v.operator, rule.type);
  return docs;
}

function buildAlerts(jobs: Job[], docs: ComplianceDocument[], invoices: Invoice[], pods: ProofOfDelivery[], loads: Load[], vehicles: Vehicle[], now: number): OpsAlert[] {
  const alerts: OpsAlert[] = [];
  const push = (severity: AlertSeverity, category: AlertCategory, title: string, detail: string, minsAgo: number, jobId: string | null, party: string | null) =>
    alerts.push({ id: `alert_${alerts.length}`, severity, category, title, detail, at: isoExact(now - minsAgo * MIN), jobId, party, acknowledged: alerts.length % 5 === 4 });
  jobs.filter((j) => j.status === "delayed").forEach((j, i) => push("critical", "Delay", `${j.reference} running late`, `${j.origin.city} to ${j.destination.city}. ETA revised to ${formatTime(j.etaAt)}.`, 6 + i * 11, j.id, j.carrier));
  jobs.filter((j) => j.status === "awaiting_driver").slice(0, 3).forEach((j, i) => push("warning", "Fleet", `${j.reference} has no driver`, `Collection ${formatTime(j.collectionAt)} from ${j.origin.city}. Assign a driver.`, 15 + i * 9, j.id, j.carrier));
  docs.filter((d) => d.status === "expired").slice(0, 5).forEach((d, i) => push("critical", "Compliance", `${d.type} expired`, `${d.entityName}: upload a valid document for review.`, 40 + i * 25, null, d.ownerParty));
  docs.filter((d) => d.status === "expiring").slice(0, 5).forEach((d, i) => push("warning", "Compliance", `${d.type} expiring soon`, `${d.entityName}: renewal required before expiry.`, 90 + i * 30, null, d.ownerParty));
  invoices.filter((inv) => inv.status === "overdue").slice(0, 4).forEach((inv, i) => push("warning", "Finance", `${inv.number} overdue`, `${inv.customer}: payment past due date.`, 120 + i * 45, inv.jobId, inv.issuer));
  pods.filter((p) => p.status === "disputed").forEach((p, i) => push("warning", "POD", "POD exception", p.note, 75 + i * 50, p.jobId, jobs.find((j) => j.id === p.jobId)?.carrier ?? null));
  pods.filter((p) => p.status === "awaiting").slice(0, 3).forEach((p, i) => push("info", "POD", "POD awaiting upload", "Delivery completed but signature not yet uploaded.", 150 + i * 40, p.jobId, jobs.find((j) => j.id === p.jobId)?.carrier ?? null));
  loads.filter((l) => l.urgent && l.status === "open").slice(0, 3).forEach((l, i) => push("info", "Marketplace", `Urgent load ${l.reference} unquoted`, `${l.origin.city} to ${l.destination.city}, ${l.vehicleType}.`, 20 + i * 15, null, null));
  vehicles.filter((v) => v.status === "maintenance").forEach((v, i) => push("info", "Fleet", `${v.registration} in workshop`, `${v.make} off road for scheduled maintenance.`, 300 + i * 60, null, v.operator));
  return alerts.sort((a, b) => b.at.localeCompare(a.at));
}

export function generateDemoData(now: number): OpsData {
  // Fixed seed so demo data is reproducible. Any constant works; it carries no meaning.
  const r = createRandom(13171804);
  const companies = buildCompanies(r, now);
  const fleet = buildFleet(r, now);
  const vehicles = fleet.vehicles;
  const loads = buildLoads(r, now);
  const quotes = buildQuotes(r, loads, now);
  const draftJobs = [...buildJobs(r, fleet.drivers, vehicles, now), ...bookingsFromAwards(loads, quotes, fleet.drivers, now)];
  const pods = buildPods(r, draftJobs, fleet.drivers);
  const jobs = settleOutcomes(draftJobs, pods);
  const drivers = settleDrivers(fleet.drivers, jobs, now);
  const invoices = buildInvoices(jobs, pods, now);
  const documents = buildDocuments(r, companies, drivers, vehicles, now);
  const alerts = buildAlerts(jobs, documents, invoices, pods, loads, vehicles, now);
  const users = buildUsers(r, companies, drivers, now);
  return {
    companies,
    groups: buildGroups(),
    users,
    drivers,
    vehicles,
    loads,
    quotes,
    jobs,
    pods,
    invoices,
    documents,
    alerts,
    conversations: buildConversations(r, loads, quotes, jobs, drivers, now),
    audit: buildAudit(r, users, jobs, loads, now),
  };
}

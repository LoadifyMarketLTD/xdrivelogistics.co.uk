import { BROKER_PARTY, CARRIER_PARTY, CUSTOMER_PARTY, OWNER_DRIVER_PARTY, PLATFORM_PARTY, ROLES, userIdForDriver } from "@/domain/roles.ts";
import type { Random } from "./random.ts";
import type {
  AuditEntry,
  Company,
  Conversation,
  Driver,
  Job,
  Load,
  Message,
  PlatformUser,
  PrivateGroup,
  Quote,
} from "@/domain/types.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();

export function buildGroups(): PrivateGroup[] {
  const g = (id: string, name: string, owner: string, members: string[], description: string): PrivateGroup => ({
    id, name, owner, members, description, allowLoadVisibility: true, allowAvailabilityVisibility: true, createdBy: owner,
  });
  return [
    g("grp_0", "Pennine Trusted Partners", CARRIER_PARTY, [OWNER_DRIVER_PARTY, "Redline Couriers", "Northway Haulage"], "Subcontractors we trust with overflow work."),
    g("grp_1", "Halden Approved Carriers", CUSTOMER_PARTY, [CARRIER_PARTY, OWNER_DRIVER_PARTY, "Swift Same-Day UK"], "Carriers approved for store deliveries."),
    g("grp_2", "Northgate Preferred Network", BROKER_PARTY, [CARRIER_PARTY, "Midshires Freight", "Coastline Logistics"], "Preferred hauliers for brokered work."),
  ];
}

const STAFF_ROLES = ["Company Admin", "Fleet Manager", "Dispatcher"];

export function buildUsers(r: Random, companies: Company[], drivers: Driver[], now: number): PlatformUser[] {
  const users: PlatformUser[] = [];
  const add = (u: Omit<PlatformUser, "id">, id = `usr_${users.length}`) => users.push({ ...u, id });
  for (const role of Object.values(ROLES)) {
    if (!role.persona.name) continue;
    add({
      name: role.persona.name,
      email: `${role.persona.name.toLowerCase().replace(/\s+/g, ".")}@demo.example`,
      role: role.label,
      party: role.persona.party,
      driverId: role.persona.driverId,
      status: "active",
      mfa: true,
      lastActiveAt: iso(now - r.int(1, 90) * MIN),
    }, role.persona.id);
  }
  for (const c of companies.filter((co) => co.type === "carrier" || co.type === "broker" || co.type === "customer")) {
    const n = c.type === "carrier" ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const name = `${r.pick(["Alex", "Sam", "Jordan", "Chris", "Morgan", "Taylor", "Jamie"])} ${r.pick(["Reid", "Lowe", "Carter", "Noble", "Hale", "Grant"])}`;
      add({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}@${c.name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
        role: c.type === "customer" ? "Customer" : c.type === "broker" ? "Broker" : STAFF_ROLES[i % STAFF_ROLES.length],
        party: c.name,
        driverId: null,
        status: c.verification === "pending" ? "pending" : c.verification === "rejected" ? "suspended" : "active",
        mfa: r.chance(0.7),
        lastActiveAt: iso(now - r.int(1, 14 * 24) * HOUR),
      });
    }
  }
  for (const d of drivers.slice(2)) {
    add({
      name: d.name,
      email: d.email,
      role: d.kind === "owner" ? "Owner Driver" : "Company Driver",
      party: d.company,
      driverId: d.id,
      status: "active",
      mfa: r.chance(0.5),
      lastActiveAt: d.gps.updatedAt,
    }, userIdForDriver(d.id));
  }
  // Company driver persona has no fixed persona name: use the driver record.
  const d0 = drivers[0];
  add({ name: d0.name, email: d0.email, role: "Company Driver", party: d0.company, driverId: d0.id, status: "active", mfa: false, lastActiveAt: d0.gps.updatedAt }, userIdForDriver(d0.id));
  return users;
}

function thread(
  id: string,
  kind: Conversation["kind"],
  refId: string | null,
  subject: string,
  lines: Array<[string, string]>,
  start: number,
  unreadBy: string[],
): Conversation {
  const messages: Message[] = lines.map(([from, body], i) => ({ id: `${id}_m${i}`, at: iso(start + i * 7 * MIN), from, body }));
  return { id, kind, refId, subject, participants: [...new Set(lines.map(([f]) => f))], messages, unreadBy };
}

export function buildConversations(r: Random, loads: Load[], quotes: Quote[], jobs: Job[], drivers: Driver[], now: number): Conversation[] {
  const out: Conversation[] = [];
  const quoted = loads.filter((l) => l.status === "quoted").slice(0, 4);
  quoted.forEach((l, i) => {
    const q = quotes.find((x) => x.loadId === l.id && x.carrier !== l.postedBy);
    if (!q) return;
    out.push(
      thread(`conv_q${i}`, "quote", q.id, `Quote on ${l.reference}`, [
        [l.postedBy, `Thanks for the quote on ${l.origin.city} to ${l.destination.city}. Can you confirm a tail-lift vehicle?`],
        [q.carrier, "Yes, tail-lift confirmed and the driver is local to collection."],
        [l.postedBy, "Great. Could you hold the price until 4pm while we confirm the booking-in slot?"],
      ], now - (i + 1) * 3 * HOUR, [q.carrier]),
    );
  });
  loads.filter((l) => l.status === "open").slice(0, 2).forEach((l, i) => {
    out.push(
      thread(`conv_l${i}`, "load", l.id, `Question about ${l.reference}`, [
        [OWNER_DRIVER_PARTY, `Is the collection on ${l.reference} from a loading bay or kerbside?`],
        [l.postedBy, "Loading bay 2, forklift on site."],
      ], now - (i + 2) * 5 * HOUR, [OWNER_DRIVER_PARTY]),
    );
  });
  jobs.filter((j) => j.driverId && ["in_transit", "delayed", "to_collection", "accepted"].includes(j.status)).slice(0, 6).forEach((j, i) => {
    const d = drivers.find((x) => x.id === j.driverId);
    if (!d) return;
    out.push(
      thread(`conv_b${i}`, "booking", j.id, `Booking ${j.reference}`, [
        [j.carrier, `${d.name}, please confirm ETA for ${j.destination.city}.`],
        [d.name, j.status === "delayed" ? "Stuck in traffic on the motorway, about 45 minutes behind." : "On schedule, will update on arrival."],
        [j.bookedBy, "Thanks. Please call the site 30 minutes before arrival."],
      ], now - (i + 1) * 40 * MIN, i % 2 === 0 ? [j.carrier] : [j.bookedBy]),
    );
  });
  out.push(
    thread("conv_d0", "direct", null, "Membership and onboarding", [
      [PLATFORM_PARTY, "Welcome to XDrive. Your company documents are approved and full marketplace access is enabled."],
      [CARRIER_PARTY, "Thank you, we have invited our dispatch team."],
    ], now - 2 * DAY, []),
  );
  return out.sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
}

export function buildAudit(r: Random, users: PlatformUser[], jobs: Job[], loads: Load[], now: number): AuditEntry[] {
  const actions: Array<[string, (i: number) => string, (i: number) => string]> = [
    ["Signed in", () => "Session", () => "Hercules Auth session started"],
    ["Posted load", (i) => loads[i % loads.length].reference, () => "Published to marketplace"],
    ["Updated job status", (i) => jobs[i % jobs.length].reference, () => "Status transition"],
    ["Approved document", () => "Compliance", () => "Goods in Transit insurance"],
    ["Exported report", () => "Finance", () => "Invoice register CSV"],
    ["Changed permissions", () => "Identity and Access", () => "Dispatcher role granted"],
  ];
  return Array.from({ length: 40 }, (_, i) => {
    const u = users[i % users.length];
    const [action, entity, detail] = actions[i % actions.length];
    const denied = i % 13 === 7;
    return {
      id: `aud_${i}`,
      at: iso(now - i * r.int(9, 40) * MIN),
      source: "demo_generated" as const,
      actorId: u.id,
      actorName: u.name,
      role: u.role.toLowerCase().replace(/\s+/g, "_"),
      roleLabel: u.role,
      party: u.party,
      authUserId: null,
      authEmail: null,
      authorisedBy: "demo_generated" as const,
      action: denied ? "Cancel job" : action,
      entity: denied ? jobs[i % jobs.length].reference : entity(i),
      detail: denied ? "Blocked: role lacks job.cancel permission" : detail(i),
      outcome: denied ? "denied" : "success",
    };
  });
}

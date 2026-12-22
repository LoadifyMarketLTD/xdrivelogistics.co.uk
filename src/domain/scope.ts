import { isCarrierRole, type Actor } from "./roles.ts";
import type { Load, OpsData, PrivateGroup } from "./types.ts";

/**
 * Tenant isolation for the prototype. Every page reads the scoped view, so a
 * persona never sees another company's private records. Production enforces
 * the same rules server-side (Supabase Row Level Security); this mirrors them.
 */
export function loadVisibleTo(load: Load, actor: Actor, groups: PrivateGroup[]): boolean {
  if (actor.role === "super_admin") return true;
  if (load.postedBy === actor.party) return true;
  if (load.status === "draft") return false;
  // Customers see only their own requests; drivers do not use the marketplace.
  if (actor.role === "customer" || actor.role === "company_driver") return false;
  if (load.visibility === "public") return true;
  if (load.visibility === "direct") return load.audience === actor.party;
  const group = groups.find((g) => g.name === load.audience);
  return !!group && (group.owner === actor.party || group.members.includes(actor.party));
}

export function scopeData(all: OpsData, actor: Actor): OpsData {
  if (actor.role === "super_admin") return all;
  const party = actor.party;
  const carrier = isCarrierRole(actor.role);
  const driverOnly = actor.role === "company_driver";

  const jobs = all.jobs.filter((j) =>
    driverOnly ? j.driverId === actor.driverId : carrier ? j.carrier === party : j.bookedBy === party || j.customer === party,
  );
  const jobIds = new Set(jobs.map((j) => j.id));
  const jobDriverIds = new Set(jobs.map((j) => j.driverId));

  const loads = all.loads.filter((l) => loadVisibleTo(l, actor, all.groups));
  const loadIds = new Set(loads.map((l) => l.id));
  const ownLoadIds = new Set(loads.filter((l) => l.postedBy === party).map((l) => l.id));

  const drivers = all.drivers.filter((d) =>
    driverOnly ? d.id === actor.driverId : carrier ? d.company === party : jobDriverIds.has(d.id),
  );
  const vehicleIds = new Set(drivers.map((d) => d.vehicleId));
  const vehicles = all.vehicles.filter((v) => (carrier ? v.operator === party : vehicleIds.has(v.id)));

  const me = driverOnly ? (drivers[0]?.name ?? "") : party;

  return {
    ...all,
    companies: all.companies,
    groups: all.groups.filter((g) => g.owner === party || g.members.includes(party)),
    users: all.users.filter((u) => u.party === party),
    drivers,
    vehicles,
    loads: loads.filter((l) => loadIds.has(l.id)),
    // Carriers see only their own bids; posters see every bid on their loads.
    quotes: all.quotes.filter((q) => ownLoadIds.has(q.loadId) || (q.carrier === party && !driverOnly)),
    jobs,
    pods: all.pods.filter((p) => jobIds.has(p.jobId)),
    invoices: driverOnly ? [] : all.invoices.filter((i) => i.issuer === party || i.customer === party),
    documents: all.documents.filter((d) => (driverOnly ? d.entityId === actor.driverId || d.entityId === drivers[0]?.vehicleId : d.ownerParty === party)),
    alerts: all.alerts.filter((a) => (driverOnly ? a.jobId !== null && jobIds.has(a.jobId) : a.party === party || (a.party === null && carrier))),
    conversations: all.conversations.filter((c) => c.participants.includes(me)),
    // By tenant id recorded on the entry, never by display name. Drivers see only their own actions.
    audit: all.audit.filter((a) => (driverOnly ? a.actorId === actor.id : a.party === party)),
  };
}

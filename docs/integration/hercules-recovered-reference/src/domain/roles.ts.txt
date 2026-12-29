/**
 * Workspace roles, demo personas and the permission matrix.
 *
 * In this prototype the role is a labelled demo switch, not an identity: the
 * signed-in Hercules user stays the same. In production the role, company
 * membership and permissions come from the XDrive backend and are enforced
 * server-side (Supabase Row Level Security plus API authorisation).
 */

export type Role =
  | "company_admin"
  | "fleet_manager"
  | "owner_driver"
  | "dispatcher"
  | "broker"
  | "customer"
  | "company_driver"
  | "super_admin";

export type Permission =
  | "load.post"
  | "quote.submit"
  | "quote.award"
  | "job.assign"
  | "job.respond"
  | "job.progress"
  | "job.cancel"
  | "pod.capture"
  | "pod.resolve"
  | "invoice.manage"
  | "invoice.pay"
  | "document.submit"
  | "document.review"
  | "availability.manage"
  | "availability.own"
  | "alerts.ack"
  | "messenger.use"
  | "finance.view"
  | "platform.govern";

export type Actor = {
  /** Stable persona/user id. Audit and history reference this, never the name. */
  id: string;
  role: Role;
  /** Company (tenant) the persona belongs to. */
  party: string;
  name: string;
  /** Set for driver personas: jobs are scoped to this driver. */
  driverId: string | null;
};

type RoleMeta = {
  label: string;
  short: string;
  description: string;
  persona: Actor;
  permissions: Permission[];
};

export const PLATFORM_PARTY = "XDrive Logistics Ltd";
export const CARRIER_PARTY = "Pennine Express Ltd";
export const OWNER_DRIVER_PARTY = "Walsh Transport";
export const BROKER_PARTY = "Northgate Freight Brokers";
export const CUSTOMER_PARTY = "Halden Retail Group";
/** Demo driver ids the generator guarantees (see demo/generate.ts). */
export const COMPANY_DRIVER_ID = "drv_0";
export const OWNER_DRIVER_ID = "drv_1";

const CARRIER_COMMON: Permission[] = ["alerts.ack", "messenger.use"];

export const ROLES: Record<Role, RoleMeta> = {
  company_admin: {
    label: "Company Admin",
    short: "Admin",
    description: "Runs a transport company: marketplace, bookings, fleet, finance, compliance and staff.",
    persona: { id: "usr_company_admin", role: "company_admin", party: CARRIER_PARTY, name: "Rachel Hughes", driverId: null },
    permissions: [
      ...CARRIER_COMMON,
      "load.post",
      "quote.submit",
      "quote.award",
      "job.assign",
      "job.progress",
      "job.cancel",
      "pod.capture",
      "pod.resolve",
      "invoice.manage",
      "invoice.pay",
      "document.submit",
      "availability.manage",
      "finance.view",
    ],
  },
  fleet_manager: {
    label: "Fleet Manager",
    short: "Fleet",
    description: "Vehicles, drivers, allocation, maintenance and fleet compliance.",
    persona: { id: "usr_fleet_manager", role: "fleet_manager", party: CARRIER_PARTY, name: "Dev Sharma", driverId: null },
    permissions: [...CARRIER_COMMON, "job.assign", "job.progress", "pod.capture", "document.submit", "availability.manage"],
  },
  owner_driver: {
    label: "Owner Driver",
    short: "Owner",
    description: "Independent transport business: finds loads, quotes, drives, invoices.",
    persona: { id: "usr_owner_driver", role: "owner_driver", party: OWNER_DRIVER_PARTY, name: "James Walsh", driverId: OWNER_DRIVER_ID },
    permissions: [
      ...CARRIER_COMMON,
      "load.post",
      "quote.submit",
      "quote.award",
      "job.assign",
      "job.respond",
      "job.progress",
      "job.cancel",
      "pod.capture",
      "invoice.manage",
      "document.submit",
      "availability.own",
      "finance.view",
    ],
  },
  dispatcher: {
    label: "Dispatcher",
    short: "Dispatch",
    description: "Coordinates drivers and vehicles, schedules and live exceptions.",
    persona: { id: "usr_dispatcher", role: "dispatcher", party: CARRIER_PARTY, name: "Liam Doyle", driverId: null },
    permissions: [...CARRIER_COMMON, "job.assign", "job.progress", "pod.capture", "availability.manage"],
  },
  broker: {
    label: "Broker",
    short: "Broker",
    description: "Posts customer freight, selects carriers and manages margin.",
    persona: { id: "usr_broker", role: "broker", party: BROKER_PARTY, name: "Hannah Price", driverId: null },
    permissions: [...CARRIER_COMMON, "load.post", "quote.award", "job.cancel", "pod.resolve", "invoice.manage", "invoice.pay", "finance.view"],
  },
  customer: {
    label: "Customer",
    short: "Customer",
    description: "Requests transport, compares quotes, tracks shipments and pays invoices.",
    persona: { id: "usr_customer", role: "customer", party: CUSTOMER_PARTY, name: "Oliver Fletcher", driverId: null },
    permissions: ["alerts.ack", "messenger.use", "load.post", "quote.award", "job.cancel", "invoice.pay", "finance.view"],
  },
  company_driver: {
    label: "Company Driver",
    short: "Driver",
    description: "Employed driver: assigned jobs, status updates and proof of delivery only.",
    persona: { id: "usr_driver_drv_0", role: "company_driver", party: CARRIER_PARTY, name: "", driverId: COMPANY_DRIVER_ID },
    permissions: ["messenger.use", "job.respond", "job.progress", "pod.capture", "availability.own"],
  },
  super_admin: {
    label: "Super Admin",
    short: "Platform",
    description: "XDrive platform governance: companies, identity, approvals, risk and audit.",
    persona: { id: "usr_super_admin", role: "super_admin", party: PLATFORM_PARTY, name: "Platform Governance", driverId: null },
    permissions: ["alerts.ack", "messenger.use", "document.review", "pod.resolve", "finance.view", "platform.govern"],
  },
};

export const ROLE_ORDER: Role[] = [
  "owner_driver",
  "company_admin",
  "fleet_manager",
  "dispatcher",
  "broker",
  "customer",
  "company_driver",
  "super_admin",
];

export const isRole = (v: unknown): v is Role => typeof v === "string" && v in ROLES;

export const can = (role: Role, permission: Permission) => ROLES[role].permissions.includes(permission);

/** Carrier-side roles operate vehicles and drivers for their own company. */
export const CARRIER_ROLES: Role[] = ["company_admin", "fleet_manager", "dispatcher", "owner_driver"];
export const isCarrierRole = (role: Role) => CARRIER_ROLES.includes(role);

/** Stable user id of the account that drives a given driver record. */
export function userIdForDriver(driverId: string): string {
  const persona = Object.values(ROLES).find((r) => r.persona.driverId === driverId)?.persona;
  return persona?.id ?? `usr_driver_${driverId}`;
}

export const ROLE_COOKIE = "xd_demo_role";
export const DEFAULT_ROLE: Role = "owner_driver";

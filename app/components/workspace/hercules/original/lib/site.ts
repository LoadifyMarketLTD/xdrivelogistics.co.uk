import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  FileCheck2,
  FileSignature,
  Gauge,
  Handshake,
  HeartPulse,
  IdCard,
  LayoutDashboard,
  ListChecks,
  Map,
  MessagesSquare,
  PackageSearch,
  PlugZap,
  PoundSterling,
  Route as RouteIcon,
  ScrollText,
  SearchCode,
  Settings,
  ShieldCheck,
  Truck,
  Users,
} from "lucide-react";
// XDrive binds these original module paths to its own App Router destinations.
type RoutePath = string;
type Role = "company_admin" | "fleet_manager" | "owner_driver" | "dispatcher" | "broker" | "customer" | "company_driver" | "super_admin";

type NavItem = {
  label: string;
  to: RoutePath;
  icon: LucideIcon;
  /** Roles whose workspace includes this module. */
  roles: Role[] | "all";
  /** Short label for the mobile bottom bar; only set on the primary four. */
  mobile?: Partial<Record<Role, string>>;
};
type NavGroup = { label: string; items: NavItem[] };

const COMMERCIAL: Role[] = ["company_admin", "owner_driver", "broker", "customer"];
const CARRIER_OPS: Role[] = ["company_admin", "fleet_manager", "owner_driver", "dispatcher"];
const OPS_VIEW: Role[] = [...CARRIER_OPS, "broker", "customer", "super_admin"];
const FINANCE: Role[] = ["company_admin", "owner_driver", "broker", "customer"];
const ALL_COMPANY: Role[] = ["company_admin", "fleet_manager", "owner_driver", "dispatcher", "broker", "customer", "company_driver"];

const CONSOLE_NAV: NavGroup[] = [
    {
      label: "Workspace",
      items: [
        { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard, roles: ALL_COMPANY },
        { label: "Command centre", to: "/command-centre", icon: Gauge, roles: ["company_admin", "super_admin"] },
        { label: "Live map", to: "/live-map", icon: Map, roles: OPS_VIEW },
        { label: "Alerts", to: "/alerts", icon: Bell, roles: "all" },
        { label: "Messenger", to: "/messenger", icon: MessagesSquare, roles: "all" },
      ],
    },
    {
      label: "Freight exchange",
      items: [
        { label: "Find loads", to: "/marketplace", icon: PackageSearch, roles: ["company_admin", "owner_driver", "broker", "super_admin"], mobile: { owner_driver: "Loads" } },
        { label: "My loads", to: "/loads", icon: Handshake, roles: [...COMMERCIAL, "super_admin"], mobile: { customer: "Loads", broker: "Loads" } },
        { label: "Quotes", to: "/quotes", icon: ClipboardList, roles: ["company_admin", "owner_driver"], mobile: { owner_driver: "Quotes" } },
      ],
    },
    {
      label: "Operations",
      items: [
        { label: "Jobs and bookings", to: "/jobs", icon: Truck, roles: [...ALL_COMPANY, "super_admin"], mobile: { owner_driver: "My Jobs", company_driver: "Jobs", dispatcher: "Jobs", fleet_manager: "Jobs", company_admin: "Jobs", customer: "Bookings", broker: "Bookings" } },
        { label: "Transport diary", to: "/diary", icon: CalendarDays, roles: [...CARRIER_OPS, "broker", "company_driver"], mobile: { owner_driver: "Diary", company_driver: "Diary", dispatcher: "Diary", fleet_manager: "Diary", company_admin: "Diary" } },
        { label: "Tracking", to: "/tracking", icon: RouteIcon, roles: OPS_VIEW, mobile: { customer: "Track", broker: "Track" } },
        { label: "Proof of delivery", to: "/pod", icon: FileSignature, roles: [...ALL_COMPANY, "super_admin"] },
      ],
    },
    {
      label: "Resources",
      items: [
        { label: "Fleet and drivers", to: "/fleet", icon: Users, roles: ["company_admin", "fleet_manager", "owner_driver", "dispatcher"] },
        { label: "Availability", to: "/availability", icon: CalendarRange, roles: ["company_admin", "fleet_manager", "owner_driver", "dispatcher", "company_driver"] },
      ],
    },
    {
      label: "Business",
      items: [
        { label: "Finance", to: "/finance", icon: PoundSterling, roles: [...FINANCE, "super_admin"], mobile: { customer: "Invoices" } },
        { label: "Compliance", to: "/compliance", icon: FileCheck2, roles: ["company_admin", "fleet_manager", "owner_driver", "company_driver", "super_admin"] },
        { label: "Analytics", to: "/analytics", icon: BarChart3, roles: ["company_admin", "broker", "owner_driver", "fleet_manager", "super_admin"] },
        { label: "Settings", to: "/settings", icon: Settings, roles: ALL_COMPANY },
      ],
    },
    {
      label: "Platform governance",
      items: [
        { label: "Platform health", to: "/admin", icon: HeartPulse, roles: ["super_admin"], mobile: { super_admin: "Platform" } },
        { label: "Companies", to: "/admin/companies", icon: Building2, roles: ["super_admin"], mobile: { super_admin: "Companies" } },
        { label: "Drivers", to: "/admin/drivers", icon: IdCard, roles: ["super_admin"] },
        { label: "Identity and access", to: "/admin/users", icon: ShieldCheck, roles: ["super_admin"] },
        { label: "Approvals", to: "/admin/approvals", icon: BadgeCheck, roles: ["super_admin"], mobile: { super_admin: "Approvals" } },
        { label: "Record inspector", to: "/admin/inspector", icon: SearchCode, roles: ["super_admin"] },
        { label: "Audit log", to: "/admin/audit", icon: ScrollText, roles: ["super_admin"] },
      ],
    },
    {
      label: "Prototype",
      items: [
        { label: "Coverage register", to: "/coverage", icon: ListChecks, roles: "all" },
        { label: "Integrations", to: "/integrations", icon: PlugZap, roles: ["company_admin", "super_admin"] },
      ],
    },
];

export const site = {
  name: "XDrive Logistics",
  motto: "Move Freight. Manage Operations. Grow Your Network.",
  tagline:
    "Enterprise prototype for the XDrive Logistics freight exchange: seven commercial workspaces and platform governance for loads, quotes, jobs, fleet, POD, finance and compliance.",
  company: "XDrive Logistics Ltd",
  nav: [
    { label: "Home", to: "/" },
    { label: "Dashboard", to: "/dashboard" },
  ] satisfies Array<{ label: string; to: RoutePath }>,
  consoleNav: CONSOLE_NAV,
};

export type ConsoleNavItem = NavItem;

export function navFor(role: Role) {
  return site.consoleNav
    .map((g) => ({ ...g, items: g.items.filter((i) => i.roles === "all" || i.roles.includes(role)) }))
    .filter((g) => g.items.length > 0);
}

/** The most specific nav item for a path, used to gate direct URL access. */
export function navItemForPath(pathname: string): NavItem | undefined {
  const items: NavItem[] = site.consoleNav.flatMap((g) => g.items);
  return items
    .filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

export function roleCanOpen(role: Role, pathname: string) {
  const item = navItemForPath(pathname);
  return !item || item.roles === "all" || item.roles.includes(role);
}

/** Mobile bottom bar: the four modules each role uses most. */
export function mobileNavFor(role: Role) {
  return site.consoleNav
    .flatMap((g) => g.items)
    .filter((i) => i.mobile?.[role])
    .slice(0, 4)
    .map((i) => ({ ...i, label: i.mobile?.[role] ?? i.label }));
}

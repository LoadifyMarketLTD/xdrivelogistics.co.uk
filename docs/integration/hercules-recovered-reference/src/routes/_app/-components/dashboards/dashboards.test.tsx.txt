import type { ReactNode } from "react";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Role } from "@/domain/roles.ts";
import { axeViolations, opsValue, renderWithOps } from "@/test/screen-helpers.tsx";
import CompanyDashboard from "./company.tsx";
import DriverDashboard from "./driver.tsx";
import OperationsDashboard from "./operations.tsx";
import OwnerDriverDashboard from "./owner-driver.tsx";
import ShipperDashboard from "./shipper.tsx";

// Dashboards link to other pages; a plain anchor stands in for the router here.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
}));

// Maps need a browser canvas; they are inspected visually instead.
vi.mock("@/components/map/ops-map.tsx", () => ({ default: () => <div>Map</div> }));

// Recharts measures its container; jsdom has no layout.
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", NoopResizeObserver);

const CASES: { role: Role; name: string; ui: () => ReactNode; heading: string }[] = [
  { role: "owner_driver", name: "Owner Driver", ui: () => <OwnerDriverDashboard />, heading: "Loads near you" },
  { role: "company_admin", name: "Company Admin", ui: () => <CompanyDashboard />, heading: "Active jobs" },
  { role: "fleet_manager", name: "Fleet Manager", ui: () => <OperationsDashboard focus="fleet" />, heading: "Workshop and roadworthiness" },
  { role: "dispatcher", name: "Dispatcher", ui: () => <OperationsDashboard focus="dispatch" />, heading: "Exceptions" },
  { role: "broker", name: "Broker", ui: () => <ShipperDashboard broker />, heading: "Active shipments" },
  { role: "customer", name: "Customer", ui: () => <ShipperDashboard broker={false} />, heading: "Active shipments" },
  { role: "company_driver", name: "Company Driver", ui: () => <DriverDashboard />, heading: "New assignments" },
];

describe("workspace dashboards", () => {
  it.each(CASES)("$name dashboard renders its panels with no accessibility violations", async ({ role, ui, heading }) => {
    const { container } = renderWithOps(ui(), opsValue(role));
    expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
    // Interactive elements must never be nested (hydration regression N7).
    expect(container.querySelector("button button, a button, button a, a a")).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });
});

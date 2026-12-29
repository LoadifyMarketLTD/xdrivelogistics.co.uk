import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Plus } from "lucide-react";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { ROLES, type Role } from "@/domain/roles.ts";
import CompanyDashboard from "./-components/dashboards/company.tsx";
import DriverDashboard from "./-components/dashboards/driver.tsx";
import OperationsDashboard from "./-components/dashboards/operations.tsx";
import OwnerDriverDashboard from "./-components/dashboards/owner-driver.tsx";
import ShipperDashboard from "./-components/dashboards/shipper.tsx";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard | XDrive Operations" }] }),
  component: DashboardPage,
});

const TITLES: Record<Role, { title: string; description: string }> = {
  owner_driver: { title: "Owner Driver Dashboard", description: "Find loads near you, track your quotes, run your jobs and get paid." },
  company_admin: { title: "Company Dashboard", description: "Commercial and operational overview of your transport company." },
  fleet_manager: { title: "Fleet Dashboard", description: "Utilisation, roadworthiness, driver hours and fleet compliance." },
  dispatcher: { title: "Dispatch Dashboard", description: "Allocate drivers, watch live progress and clear exceptions." },
  broker: { title: "Broker Dashboard", description: "Customer freight, carrier quotes, live shipments and margin." },
  customer: { title: "Customer Dashboard", description: "Your transport requests, quotes, shipments and invoices." },
  company_driver: { title: "Driver Dashboard", description: "Your assigned jobs, next stop and proof of delivery." },
  super_admin: { title: "Platform Dashboard", description: "Use Platform health for governance." },
};

function DashboardPage() {
  const { actor, can } = useOps();
  const t = TITLES[actor.role];
  return (
    <PageContainer>
      <PageHeader
        eyebrow={`${ROLES[actor.role].label} workspace`}
        title={t.title}
        description={t.description}
        actions={
          can("load.post") ? (
            <Button render={<Link to="/loads" search={{ post: true }} />} nativeButton={false}>
              <Plus className="size-4" /> Post load
            </Button>
          ) : actor.role === "company_admin" ? null : (
            <Button variant="secondary" render={<Link to="/jobs" />} nativeButton={false}>
              Jobs <ArrowRight className="size-4" />
            </Button>
          )
        }
      />
      <Body role={actor.role} />
    </PageContainer>
  );
}

function Body({ role }: { role: Role }) {
  switch (role) {
    case "owner_driver":
      return <OwnerDriverDashboard />;
    case "fleet_manager":
      return <OperationsDashboard focus="fleet" />;
    case "dispatcher":
      return <OperationsDashboard focus="dispatch" />;
    case "broker":
      return <ShipperDashboard broker />;
    case "customer":
      return <ShipperDashboard broker={false} />;
    case "company_driver":
      return <DriverDashboard />;
    case "company_admin":
      return <CompanyDashboard />;
    case "super_admin":
      return <OperationsDashboard focus="dispatch" />;
  }
}

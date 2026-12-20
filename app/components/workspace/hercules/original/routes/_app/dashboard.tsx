'use client';
import type {ReactNode} from "react";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
export type DashboardRole="owner_driver"|"company_admin"|"fleet_manager"|"dispatcher"|"broker"|"customer"|"company_driver";
const ROLES:Record<DashboardRole,{label:string}>={owner_driver:{label:"Owner Driver"},company_admin:{label:"Company Admin"},fleet_manager:{label:"Fleet Manager"},dispatcher:{label:"Dispatcher"},broker:{label:"Broker"},customer:{label:"Customer"},company_driver:{label:"Company Driver"}};
const TITLES: Record<DashboardRole, { title: string; description: string }> = {
  owner_driver: { title: "Owner Driver Dashboard", description: "Find loads near you, track your quotes, run your jobs and get paid." },
  company_admin: { title: "Company Dashboard", description: "Commercial and operational overview of your transport company." },
  fleet_manager: { title: "Fleet Dashboard", description: "Utilisation, roadworthiness, driver hours and fleet compliance." },
  dispatcher: { title: "Dispatch Dashboard", description: "Allocate drivers, watch live progress and clear exceptions." },
  broker: { title: "Broker Dashboard", description: "Customer freight, carrier quotes, live shipments and margin." },
  customer: { title: "Customer Dashboard", description: "Your transport requests, quotes, shipments and invoices." },
  company_driver: { title: "Driver Dashboard", description: "Your assigned jobs, next stop and proof of delivery." },
};

export default function DashboardPage({role,actions,children,showHeader=true}:{role:DashboardRole;actions?:ReactNode;children:ReactNode;showHeader?:boolean}) {
  const t = TITLES[role];
  return (
    <PageContainer>
      {showHeader && <PageHeader
        eyebrow={ROLES[role].label+" workspace"}
        title={t.title}
        description={t.description}
        actions={actions}
      />}
      {children}
    </PageContainer>
  );
}
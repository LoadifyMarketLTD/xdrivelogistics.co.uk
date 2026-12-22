"use client";
import { useState } from "react";
import { Building2, CheckCircle2, CreditCard, Database, KeyRound, Lock, Mail, MapPin, PlugZap, Satellite, ServerCog, ShieldCheck, XCircle } from "lucide-react";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import Panel from "../../components/panel";
import StatusBadge from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { Spinner } from "../../components/ui/spinner";
import type { IntegrationId, IntegrationTest } from "../../../../useIntegrationStatus";

const SERVICES: Array<{ id: IntegrationId; name: string; description: string; icon: typeof Database; feeds: string[]; testable: boolean }> = [
  { id: "xdrive_api", name: "XDrive Platform API", description: "Jobs, loads, quotes, POD and invoices for this workspace.", icon: ServerCog, feeds: ["Freight marketplace", "Loads and quotes", "Jobs and bookings", "Proof of delivery", "Finance"], testable: true },
  { id: "supabase", name: "XDrive Supabase", description: "Member, driver, vehicle and compliance records.", icon: Database, feeds: ["Fleet and drivers", "Driver availability", "Compliance", "Analytics"], testable: true },
  { id: "stripe", name: "Stripe", description: "Card checkout from buyer to carrier on approved invoices.", icon: CreditCard, feeds: ["Invoice payments", "Billing and membership"], testable: true },
  { id: "email", name: "Email delivery", description: "Invoices and operational notifications sent by email.", icon: Mail, feeds: ["Invoice delivery", "Notifications"], testable: false },
  { id: "maps", name: "Address and routing", description: "Address lookup, postcodes and road distance.", icon: MapPin, feeds: ["Post load", "Distances"], testable: false },
  { id: "companies_house", name: "Companies House", description: "Company number checks during onboarding.", icon: Building2, feeds: ["Company verification"], testable: false },
  { id: "telematics", name: "Vehicle telematics", description: "Signed GPS positions from a vehicle tracking provider.", icon: Satellite, feeds: ["Live map", "Tracking"], testable: false },
];

const PRINCIPLES = [
  { icon: Lock, title: "Read-only by design", text: "Connection tests only read. They cannot create, edit, pay or delete anything." },
  { icon: KeyRound, title: "Secrets stay on the server", text: "Keys are stored as server secrets and are never sent to the browser." },
  { icon: Database, title: "No duplicate database", text: "This page reads status on demand. It does not copy or store your records." },
  { icon: ShieldCheck, title: "Company access only", text: "Status needs an active membership. Tests need a company owner or administrator." },
];

export default function IntegrationsPage({ configured, error, test }: { configured: Record<IntegrationId, boolean> | null; error: string; test: (id: IntegrationId) => Promise<IntegrationTest> }) {
  const [testing, setTesting] = useState<IntegrationId | null>(null);
  const [results, setResults] = useState<Partial<Record<IntegrationId, IntegrationTest>>>({});

  const runTest = async (id: IntegrationId) => {
    setTesting(id);
    const result = await test(id);
    setResults((prev) => ({ ...prev, [id]: result }));
    setTesting(null);
  };

  return (
    <PageContainer>
      <PageHeader eyebrow="Business" title="Integrations" description="The services XDrive uses for this workspace, with their current server configuration." />
      {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PRINCIPLES.map((p) => (
          <div key={p.title} className="rounded-xl border bg-card p-4">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary"><p.icon className="size-4" /></span>
            <p className="pt-3 text-sm font-semibold">{p.title}</p>
            <p className="pt-1 text-xs text-muted-foreground">{p.text}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {SERVICES.map((s) => {
          const ready = configured?.[s.id];
          const result = results[s.id];
          return (
            <Panel
              key={s.id}
              title={<span className="flex items-center gap-2"><s.icon className="size-4 text-primary" />{s.name}</span>}
              description={s.description}
              actions={
                configured ? (
                  <StatusBadge tone={ready ? "success" : "neutral"}>{ready ? "Configured" : "Not connected"}</StatusBadge>
                ) : error ? (
                  <StatusBadge tone="warning">Unknown</StatusBadge>
                ) : (
                  <Skeleton className="h-6 w-24" />
                )
              }
              bodyClassName="space-y-4 p-4"
            >
              <div>
                <p className="pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Powers</p>
                <div className="flex flex-wrap gap-1.5">
                  {s.feeds.map((f) => (
                    <span key={f} className="rounded-full border px-2.5 py-0.5 text-xs">{f}</span>
                  ))}
                </div>
              </div>
              {result ? (
                <div role="status" className={`flex items-start gap-2 rounded-lg p-3 text-sm ${result.ok ? "bg-xd-deep-green/10 text-xd-deep-green" : "bg-xd-danger/10 text-xd-danger"}`}>
                  {result.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
                  <span>
                    {result.message}
                    {result.latencyMs !== null ? ` · ${result.latencyMs} ms` : ""}
                  </span>
                </div>
              ) : null}
              {s.testable ? (
                <Button variant={ready ? "default" : "secondary"} disabled={testing !== null || !ready} onClick={() => void runTest(s.id)}>
                  {testing === s.id ? <Spinner /> : <PlugZap className="size-4" />}
                  Test read-only connection
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">Shows server configuration only. No connection test is available for this service.</p>
              )}
            </Panel>
          );
        })}
      </div>
    </PageContainer>
  );
}

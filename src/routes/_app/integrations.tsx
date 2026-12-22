import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useAction, useConvexAuth, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import {
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  PlugZap,
  ServerCog,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import Panel from "@/components/panel.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { api } from "@/convex/_generated/api.js";

export const Route = createFileRoute("/_app/integrations")({
  head: () => ({ meta: [{ title: "Integrations | XDrive Operations" }] }),
  component: IntegrationsPage,
});

type ServiceId = "xdrive_api" | "supabase";
type TestResult = { ok: boolean; status: number | null; latencyMs: number | null; message: string };

const SERVICES: Record<ServiceId, { name: string; description: string; icon: typeof Database; secrets: string[]; feeds: string[] }> = {
  xdrive_api: {
    name: "XDrive Platform API",
    description: "Jobs, loads, quotes, POD and invoice readiness from the live XDrive platform.",
    icon: ServerCog,
    secrets: ["XDRIVE_API_BASE_URL", "XDRIVE_API_TOKEN"],
    feeds: ["Freight marketplace", "Loads and quotes", "Jobs and bookings", "Proof of delivery", "Finance"],
  },
  supabase: {
    name: "XDrive Supabase",
    description: "Member, driver, vehicle and compliance records from the existing Supabase project.",
    icon: Database,
    secrets: ["SUPABASE_URL", "SUPABASE_READONLY_KEY"],
    feeds: ["Fleet and drivers", "Driver availability", "Compliance", "Analytics"],
  },
};

const PRINCIPLES = [
  { icon: Lock, title: "Read-only by design", text: "The console only sends GET requests. It cannot create, edit or delete anything on the production platform." },
  { icon: KeyRound, title: "Secrets stay on the server", text: "Keys are stored as backend secrets and are never sent to the browser or written into code." },
  { icon: Database, title: "No duplicate database", text: "Live records are read on demand and not copied. Demonstration data lives only in each browser session." },
  { icon: ShieldCheck, title: "Single sign-on", text: "Access uses the console's managed sign-in. No separate user accounts or passwords are created." },
];

function IntegrationsPage() {
  const { isAuthenticated } = useConvexAuth();
  const status = useQuery(api.integrations.status, isAuthenticated ? {} : "skip");
  const test = useAction(api.integrations.testConnection);
  const [testing, setTesting] = useState<ServiceId | null>(null);
  const [results, setResults] = useState<Partial<Record<ServiceId, TestResult>>>({});

  const runTest = async (service: ServiceId) => {
    setTesting(service);
    try {
      const r = await test({ service });
      setResults((prev) => ({ ...prev, [service]: r }));
      if (r.ok) toast.success(`${SERVICES[service].name}: ${r.message}`);
      else toast.error(`${SERVICES[service].name}: ${r.message}`);
    } catch (error) {
      const message = error instanceof ConvexError && typeof error.data?.message === "string" ? error.data.message : "Connection test failed";
      toast.error(message);
    } finally {
      setTesting(null);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Business"
        title="Integrations"
        description="Secure, read-only connections to existing XDrive Logistics APIs and Supabase. Until connected, every module shows clearly labelled demonstration data."
      />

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
        {(Object.keys(SERVICES) as ServiceId[]).map((id) => {
          const s = SERVICES[id];
          const st = status?.find((x) => x.id === id);
          const result = results[id];
          return (
            <Panel
              key={id}
              title={<span className="flex items-center gap-2"><s.icon className="size-4 text-primary" />{s.name}</span>}
              description={s.description}
              actions={
                status === undefined ? (
                  <Skeleton className="h-6 w-24" />
                ) : st?.configured ? (
                  <StatusBadge tone="success">Configured</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Not connected</StatusBadge>
                )
              }
              bodyClassName="space-y-4 p-4"
            >
              <div>
                <p className="pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Required secrets</p>
                <div className="flex flex-wrap gap-1.5">
                  {s.secrets.map((k) => (
                    <code key={k} className="rounded-md bg-muted px-2 py-1 font-mono text-xs">{k}</code>
                  ))}
                </div>
                {st?.host ? <p className="pt-2 text-xs text-muted-foreground">Host: {st.host}</p> : null}
              </div>
              <div>
                <p className="pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Powers</p>
                <div className="flex flex-wrap gap-1.5">
                  {s.feeds.map((f) => (
                    <span key={f} className="rounded-full border px-2.5 py-0.5 text-xs">{f}</span>
                  ))}
                </div>
              </div>
              {result ? (
                <div className={`flex items-start gap-2 rounded-lg p-3 text-sm ${result.ok ? "bg-xd-deep-green/10 text-xd-deep-green" : "bg-xd-danger/10 text-xd-danger"}`}>
                  {result.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
                  <span>
                    {result.message}
                    {result.status ? ` HTTP ${result.status}` : ""}
                    {result.latencyMs !== null ? ` · ${result.latencyMs} ms` : ""}
                  </span>
                </div>
              ) : null}
              <Button
                variant={st?.configured ? "default" : "secondary"}
                disabled={testing !== null || status === undefined}
                onClick={() => void runTest(id)}
              >
                {testing === id ? <Spinner /> : <PlugZap className="size-4" />}
                Test read-only connection
              </Button>
            </Panel>
          );
        })}
      </div>

      <Panel title="How to connect" bodyClassName="p-4">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Ask the XDrive platform team for a read-only API token and a Supabase key limited to read access.</li>
          <li>Open the Secrets tab in the app builder (under Advanced) and add the four secrets listed above. URLs must start with https.</li>
          <li>Return here and press Test read-only connection on each card.</li>
          <li>Once both pass, modules can be switched from demonstration data to live data one at a time.</li>
        </ol>
      </Panel>
    </PageContainer>
  );
}

import { useState } from "react";
import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";
import AppSidebar from "@/components/console/app-sidebar.tsx";
import MobileNav from "@/components/console/mobile-nav.tsx";
import SignInGate from "@/components/console/sign-in-gate.tsx";
import TopBar from "@/components/console/top-bar.tsx";
import PageContainer from "@/components/page-container.tsx";
import OpsDataProvider from "@/components/providers/ops-data.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  ErrorState,
  ErrorStateContent,
  ErrorStateDescription,
  ErrorStateHeader,
  ErrorStateMedia,
  ErrorStateTitle,
} from "@/components/ui/error-state.tsx";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { useOps } from "@/hooks/use-ops.ts";
import { readDemoRole } from "@/lib/demo-role.ts";
import { z } from "zod";
import { ROLE_ORDER, ROLES } from "@/domain/roles.ts";
import { roleCanOpen } from "@/lib/site.ts";

export const Route = createFileRoute("/_app")({
  // `?workspace=` deep-links a demo workspace for review and handover. Like
  // the cookie it is a display preference only and grants nothing.
  validateSearch: z.object({ workspace: z.enum(ROLE_ORDER).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ workspace: search.workspace }),
  // The loader runs on the server first, so the browser hydrates against the
  // same reference time and workspace, and the demo dataset matches exactly.
  loader: ({ deps }) => ({ anchor: Math.floor(Date.now() / 60_000) * 60_000, role: deps.workspace ?? readDemoRole() }),
  staleTime: Infinity,
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: AppLayout,
});

function AppLayout() {
  const { user } = useAuth();
  const loaderData = Route.useLoaderData();
  // Freeze the anchor for the session so data never regenerates mid-use.
  const [anchor] = useState(loaderData.anchor);
  if (!user) return <SignInGate />;
  return (
    <OpsDataProvider anchor={anchor} initialRole={loaderData.role} auth={{ userId: user.id, email: user.email }}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-background">
          <TopBar />
          <main className="min-w-0 flex-1 pb-16 md:pb-0">
            <WorkspaceGate />
          </main>
          <MobileNav />
        </SidebarInset>
      </SidebarProvider>
    </OpsDataProvider>
  );
}

/** Modules outside the current workspace show a clear permission state. */
function WorkspaceGate() {
  const { actor } = useOps();
  const { pathname } = useLocation();
  if (roleCanOpen(actor.role, pathname)) return <Outlet />;
  return (
    <PageContainer>
      <ErrorState className="py-20">
        <ErrorStateHeader>
          <ErrorStateMedia variant="icon">
            <ShieldOff />
          </ErrorStateMedia>
          <ErrorStateTitle>Not part of the {ROLES[actor.role].label} workspace</ErrorStateTitle>
          <ErrorStateDescription>
            This module is restricted by role. Switch workspace from the sidebar to explore it as another persona.
          </ErrorStateDescription>
        </ErrorStateHeader>
        <ErrorStateContent>
          <Button render={<Link to="/dashboard" />} nativeButton={false}>
            Go to dashboard
          </Button>
        </ErrorStateContent>
      </ErrorState>
    </PageContainer>
  );
}

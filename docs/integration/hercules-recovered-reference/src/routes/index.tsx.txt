import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  FileSignature,
  Gauge,
  Map,
  PackageSearch,
  PoundSterling,
  ShieldCheck,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { site } from "@/lib/site.ts";
import { DEMO_TENANT_ISSUER } from "@/lib/tenant-config.ts";
import { issuerFooter } from "@/domain/issuer.ts";
import { getOrigin } from "@/lib/origin.ts";

export const Route = createFileRoute("/")({
  loader: () => {
    const origin = getOrigin();
    return { ogImage: `${origin}/brand/og-xdrive-light.png`, ogUrl: `${origin}/` };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${site.name} | XDrive Logistics` },
      { name: "description", content: site.tagline },
      ...(loaderData
        ? [
            { property: "og:url", content: loaderData.ogUrl },
            { property: "og:image", content: loaderData.ogImage },
            { name: "twitter:card", content: "summary_large_image" },
            { name: "twitter:image", content: loaderData.ogImage },
          ]
        : []),
    ],
  }),
  component: Landing,
});

const MODULES = [
  { icon: Gauge, title: "Command centre", text: "Every live job, load, alert and pound of revenue on one screen." },
  { icon: Map, title: "Live operations map", text: "Vehicles, routes and delays plotted across the UK network." },
  { icon: PackageSearch, title: "Freight marketplace", text: "Posted loads, carrier quotes and awards in a single workflow." },
  { icon: Users, title: "Fleet and drivers", text: "Vehicles, drivers, availability and the transport diary." },
  { icon: FileSignature, title: "Proof of delivery", text: "Signatures, photos and GPS verification before invoicing." },
  { icon: PoundSterling, title: "Finance and invoicing", text: "Invoice readiness, receivables and overdue tracking." },
  { icon: ShieldCheck, title: "Compliance", text: "Insurance, licences, MOTs and identity checks with expiry alerts." },
  { icon: BarChart3, title: "Performance analytics", text: "Revenue, on-time delivery, lanes and marketplace conversion." },
];

const STATS = [
  { value: "14", label: "Operational modules" },
  { value: "0%", label: "XDrive commission" },
  { value: "24/7", label: "Live job visibility" },
  { value: "UK", label: "Network coverage" },
];

const EASE = [0.22, 1, 0.36, 1] as const;

function Landing() {
  const { user } = useAuth();
  const cta = user ? (
    <Button size="lg" className="h-11 px-5" render={<Link to="/command-centre" />} nativeButton={false}>
      Open command centre <ArrowRight className="size-4" />
    </Button>
  ) : (
    <SignInButton size="lg" className="h-11 px-5" signInText="Sign in to the console" />
  );

  return (
    <div className="min-h-screen bg-background">
      <main>
      <section className="relative overflow-hidden bg-[#0B2F6B] text-white">
        <img
          src="https://images.unsplash.com/photo-1555670576-c05bccae67d8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1920"
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-[linear-gradient(110deg,#0B2F6B_25%,rgba(11,47,107,0.78)_60%,rgba(247,149,2,0.28))]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:48px_48px]" />
        <div className="relative mx-auto max-w-6xl px-6">
          <nav className="flex items-center justify-between py-6">
            <img src="/brand/xdrive-logo-on-navy.png" alt="XDrive Logistics" width={440} height={121} className="h-11 w-auto" />
            {user ? (
              <Link to="/command-centre" className="cursor-pointer text-sm text-white/80 hover:text-white">
                Go to console
              </Link>
            ) : (
              <SignInButton size="sm" variant="secondary" />
            )}
          </nav>
          <div className="max-w-3xl pt-16 pb-24 md:pt-24 md:pb-32">
            <motion.p
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
              className="text-xs font-semibold tracking-[0.2em] text-[#F79502] uppercase"
            >
              Move Freight. Manage Operations. Grow Your Network.
            </motion.p>
            <motion.h1
              initial={{ y: 16 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.7, delay: 0.05, ease: EASE }}
              className="pt-5 text-4xl font-semibold tracking-tight text-balance md:text-6xl"
            >
              Run the whole freight exchange from one command centre.
            </motion.h1>
            <motion.p
              initial={{ y: 16 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.7, delay: 0.12, ease: EASE }}
              className="max-w-2xl pt-6 text-lg text-white/70"
            >
              Posted work, courier quotes, awarded jobs, dispatch, POD and invoice readiness,
              with live visibility of every vehicle on the UK network.
            </motion.p>
            <motion.div
              initial={{ y: 16 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: EASE }}
              className="flex flex-wrap items-center gap-4 pt-9"
            >
              {cta}
              <span className="text-sm text-white/55">Restricted to authorised XDrive staff</span>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="border-b bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="border-r px-6 py-8 last:border-r-0 max-md:nth-[2]:border-r-0">
              <div className="text-3xl font-semibold tracking-tight text-primary">{s.value}</div>
              <div className="pt-1 text-sm text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">Every operational workflow, connected.</h2>
          <p className="pt-3 text-muted-foreground">
            Built around how XDrive actually works: a reviewed network of customers, brokers, carriers and owner drivers.
          </p>
        </div>
        <div className="grid gap-4 pt-10 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((m, i) => (
            <motion.div
              key={m.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.05, ease: EASE }}
              className="rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <m.icon className="size-4" />
              </span>
              <h3 className="pt-4 font-semibold">{m.title}</h3>
              <p className="pt-1 text-sm text-muted-foreground">{m.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#0B2F6B] p-8 text-white md:flex-row md:items-center md:p-10">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight">Safe to evaluate.</h2>
            <p className="pt-2 text-sm text-white/65">
              The console runs on clearly labelled demonstration data, separate from the XDrive production platform.
              Live data connects through a read-only integration layer when you are ready.
            </p>
          </div>
          {cta}
        </div>
      </section>
      </main>

      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 text-xs text-muted-foreground md:flex-row md:justify-between">
          <span>© {new Date().getFullYear()} {issuerFooter(DEMO_TENANT_ISSUER)}.</span>
          <a href="https://www.xdrivelogistics.co.uk" className="cursor-pointer hover:text-foreground">xdrivelogistics.co.uk</a>
        </div>
      </footer>
    </div>
  );
}

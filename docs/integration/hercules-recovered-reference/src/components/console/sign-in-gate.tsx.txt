import { ShieldCheck } from "lucide-react";
import { SignInButton } from "@/components/ui/signin.tsx";

/** Shown inside the console when no one is signed in. */
export default function SignInGate() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,oklch(0.93_0.04_263),transparent_60%)] p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-xl shadow-slate-900/5">
        <img src="/brand/xdrive-logo-primary.png" alt="XDrive Logistics" width={480} height={164} className="mx-auto h-16 w-auto" />
        <h1 className="pt-5 text-xl font-semibold tracking-tight">Sign in to the Operations Console</h1>
        <p className="pt-2 text-sm text-muted-foreground">
          The console is restricted to authorised XDrive operations staff.
        </p>
        <SignInButton className="mt-6 w-full" size="lg" signInText="Sign in to continue" />
        <p className="flex items-center justify-center gap-1.5 pt-5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          Secure single sign-on
        </p>
      </div>
    </main>
  );
}

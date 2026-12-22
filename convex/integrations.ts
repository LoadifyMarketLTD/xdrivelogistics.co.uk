import { ConvexError, v } from "convex/values";
import { action, env, query } from "./_generated/server";
import type { ActionCtx, QueryCtx } from "./_generated/server";

/**
 * Read-only bridge to existing XDrive Logistics systems.
 *
 * - Only GET requests are ever made, so the production platform cannot be modified.
 * - Credentials live in backend secrets and never reach the browser.
 * - Nothing fetched is stored here, so no copy of production data is created.
 */

type ServiceId = "xdrive_api" | "supabase";

type ServiceStatus = {
  id: ServiceId;
  configured: boolean;
  host: string | null;
};

async function requireUser(ctx: QueryCtx | ActionCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({ message: "Sign in to manage integrations", code: "UNAUTHENTICATED" });
  }
  return identity;
}

/** Only HTTPS URLs are accepted, so credentials never travel in plain text. */
function safeHttpsUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function serviceConfig(id: ServiceId) {
  if (id === "xdrive_api") {
    return {
      base: safeHttpsUrl(env.XDRIVE_API_BASE_URL),
      key: env.XDRIVE_API_TOKEN,
      path: "/health",
      headers: (key: string): Record<string, string> => ({ Authorization: `Bearer ${key}` }),
    };
  }
  return {
    base: safeHttpsUrl(env.SUPABASE_URL),
    key: env.SUPABASE_READONLY_KEY,
    path: "/rest/v1/",
    headers: (key: string): Record<string, string> => ({ apikey: key, Authorization: `Bearer ${key}` }),
  };
}

/** Which connections are configured. Returns hosts only, never secret values. */
export const status = query({
  args: {},
  handler: async (ctx): Promise<ServiceStatus[] | null> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return (["xdrive_api", "supabase"] as const).map((id) => {
      const cfg = serviceConfig(id);
      return { id, configured: !!cfg.base && !!cfg.key, host: cfg.base?.host ?? null };
    });
  },
});

/** Sends a single read-only GET to confirm the service is reachable. */
export const testConnection = action({
  args: { service: v.union(v.literal("xdrive_api"), v.literal("supabase")) },
  handler: async (ctx, args): Promise<{ ok: boolean; status: number | null; latencyMs: number | null; message: string }> => {
    await requireUser(ctx);
    const cfg = serviceConfig(args.service);
    if (!cfg.base || !cfg.key) {
      return { ok: false, status: null, latencyMs: null, message: "Not configured. Add the secrets first." };
    }
    const url = new URL(cfg.path, cfg.base);
    const started = Date.now();
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json", ...cfg.headers(cfg.key) },
        // Refuse redirects so the request cannot be bounced to another host.
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - started;
      if (res.status >= 300 && res.status < 400) {
        return { ok: false, status: res.status, latencyMs, message: "Service redirected; redirects are blocked for safety." };
      }
      return {
        ok: res.ok,
        status: res.status,
        latencyMs,
        message: res.ok ? "Connected (read-only)." : res.status === 401 || res.status === 403 ? "Credentials rejected." : "Service responded with an error.",
      };
    } catch {
      return { ok: false, status: null, latencyMs: null, message: "Could not reach the service." };
    }
  },
});

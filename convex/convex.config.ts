import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    HERCULES_OIDC_AUTHORITY: v.string(),
    HERCULES_OIDC_CLIENT_ID: v.string(),
    HERCULES_API_KEY: v.string(),
    // Read-only connections to existing XDrive infrastructure. All optional:
    // the console runs on demonstration data until they are set.
    XDRIVE_API_BASE_URL: v.optional(v.string()),
    XDRIVE_API_TOKEN: v.optional(v.string()),
    SUPABASE_URL: v.optional(v.string()),
    SUPABASE_READONLY_KEY: v.optional(v.string()),
  },
});

export default app;

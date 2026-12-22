import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSUMPTIONS } from "./assumptions.ts";
import { COMPLIANCE_RULES } from "./compliance-rules.ts";

const DIR = join(process.cwd(), "src/domain");
const FORBIDDEN = /from\s+["'](react|react-dom|@tanstack\/[^"']+|convex(\/[^"']*)?|@convex-dev\/[^"']+|@usehercules\/[^"']+|cloudflare:[^"']+|@cloudflare\/[^"']+|@\/(?!domain\/)[^"']+)["']/;

describe("portable domain layer", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("has source files", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it.each(files)("%s imports no framework, backend or app code", (f) => {
    const src = readFileSync(join(DIR, f), "utf8");
    const bad = src.split("\n").filter((l) => /^\s*(import|export)\b/.test(l) && FORBIDDEN.test(l));
    expect(bad).toEqual([]);
  });

  it.each(files)("%s uses no browser or runtime globals", (f) => {
    // Strip comments and string literals so words like "document" in user-facing text do not count.
    const src = readFileSync(join(DIR, f), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
      .replace(/`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
    expect(src).not.toMatch(/\b(window|document|localStorage|sessionStorage|navigator)\s*[.[]|\bprocess\.env\b|\bimport\.meta\b|\btypeof\s+(window|document)\b/);
  });
});

describe("business values register", () => {
  it("gives every value an owner, and keeps unverified values unconfirmed", () => {
    for (const a of Object.values(ASSUMPTIONS)) {
      expect(a.owner.length).toBeGreaterThan(0);
      // Only values read in XDrive main may be confirmed; R2 decisions await owner sign-off.
      expect(a.confirmed).toBe(a.basis === "verified_main");
      if (a.basis === "verified_main") expect(a.note).toMatch(/main/i);
    }
  });

  it("keeps every compliance rule unconfirmed", () => {
    expect(COMPLIANCE_RULES.every((r) => r.confirmed === false)).toBe(true);
  });

  it("has no broker margin anywhere in the source", () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".ts") || e.name.endsWith(".tsx") ? [join(d, e.name)] : []));
    const hits = walk(join(process.cwd(), "src")).filter((f) => !f.endsWith(".test.ts") && /BROKER_MARGIN/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});

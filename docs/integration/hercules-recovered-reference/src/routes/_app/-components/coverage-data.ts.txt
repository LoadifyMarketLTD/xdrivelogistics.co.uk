/**
 * Truth-mode coverage register for R1, scored against the official XDH gates
 * G01–G08. Results are PASS, FAIL, NOT TESTED or BLOCKED only. Evidence is
 * prototype evidence (unit tests, visual review in this build); none of it is
 * production acceptance.
 */
export type GateResult = "PASS" | "FAIL" | "NOT TESTED" | "BLOCKED";
export type AreaStatus = "VERIFIED" | "IMPLEMENTED" | "BLOCKED";
type GateId = "G01" | "G02" | "G03" | "G04" | "G05" | "G06" | "G07" | "G08";

export const GATES: Array<{ id: GateId; name: string; test: string }> = [
  { id: "G01", name: "Functional", test: "Primary actions work in the prototype" },
  { id: "G02", name: "Visual", test: "Inspected at desktop and 375px in this build" },
  { id: "G03", name: "UX", test: "Clear states, labels, reasons and next actions" },
  { id: "G04", name: "Data integrity", test: "Rules enforced by the domain store, unit tested" },
  { id: "G05", name: "Security and permissions", test: "Server-side authorisation and RLS. Client demo guards do not count" },
  { id: "G06", name: "End-to-end", test: "Real flow across UI, backend and database" },
  { id: "G07", name: "Regression", test: "Covered by the automated suite, passing" },
  { id: "G08", name: "Evidence and checkpoint", test: "Evidence recorded and a checkpoint saved" },
];

type Row = { area: string; status: AreaStatus; gates: Partial<Record<GateId, GateResult>>; evidence: string };

// G05 needs the XDrive Supabase schema and RLS; G06 needs a real backend and devices. Neither exists here.
const proto = (g: Partial<Record<GateId, GateResult>>): Partial<Record<GateId, GateResult>> => ({ G05: "BLOCKED", G06: "BLOCKED", G08: "PASS", ...g });

export const COVERAGE: Row[] = [
  { area: "Workspaces and demo role switch", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Context exposes tenant-scoped data only (D3). Role is a demo persona, not server-authorised." },
  { area: "Freight exchange: find loads and filters", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Visibility scoping unit tested. Distances are estimates, not routed." },
  { area: "Quotes: submit, withdraw, accept, reject", status: "VERIFIED", gates: proto({ G01: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Single award and duplicate-award denial tested. Quote range is an UNCONFIRMED assumption." },
  { area: "Post load (up to 8 stops)", status: "VERIFIED", gates: proto({ G01: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Store allocates references; repeated submission rejected by request id (tests). Attachments recorded by name only." },
  { area: "Multi-stop execution and outcomes", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Per-stop arrive, complete, failed, not delivered; reasons required; failed or skipped drops never count as delivered (D1, tests)." },
  { area: "Lifecycle timeline (evidence based)", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G04: "PASS", G07: "PASS" }), evidence: "A stage shows done only with a recorded action, labelled generated history or its own record (tests)." },
  { area: "Jobs and driver assignment", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Cancel and failed collection require a reason and close open stops (tests)." },
  { area: "Diary and conflicts", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Sweep-line overlap; nested, multiple and long-over-short cases plus brute-force comparison (D2, tests)." },
  { area: "Tracking and live map", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G07: "NOT TESTED" }), evidence: "All positions labelled simulated. No device feed connected." },
  { area: "Proof of delivery capture", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Real signature pad, camera input and device location. Captured files stay in this browser session; storage not connected (tests)." },
  { area: "Finance: invoices, VAT, ledgers", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G04: "PASS", G07: "PASS" }), evidence: "No broker margin. VAT treatments verified in XDrive main. Partial delivery invoiced at the agreed price with buyer approval: R2 decision, not XDrive authority. Unpriced jobs cannot be invoiced (tests)." },
  { area: "Payments: Stripe and Pay by Bank", status: "BLOCKED", gates: { G01: "BLOCKED", G06: "BLOCKED", G05: "BLOCKED" }, evidence: "Readiness only. Pay by Bank via Stripe Checkout dashboard settings is an R2 decision. Needs XDrive's own payment accounts." },
  { area: "Compliance documents", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Resubmission requires the real expiry date. All rules UNCONFIRMED and not enforced." },
  { area: "Messenger and alerts", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G07: "NOT TESTED" }), evidence: "Session only; push, email and SMS not connected." },
  { area: "Super Admin: registers, 360, inspector", status: "IMPLEMENTED", gates: proto({ G01: "PASS", G02: "PASS", G07: "NOT TESTED" }), evidence: "Changes are simulated in the session." },
  { area: "Audit log and identity", status: "VERIFIED", gates: proto({ G01: "PASS", G02: "PASS", G03: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Stable actor id, signed-in account and authorisation source recorded; generated history kept separate (tests)." },
  { area: "Exports: CSV, XLSX, PDF", status: "VERIFIED", gates: proto({ G01: "PASS", G04: "PASS", G07: "PASS" }), evidence: "Real sample files generated and read back: numbers numeric, formula text neutralised, page x of y, UK zone (tests)." },
  { area: "Portable domain layer", status: "VERIFIED", gates: proto({ G04: "PASS", G07: "PASS" }), evidence: "src/domain imports no React, TanStack, Convex, Hercules or Cloudflare code; no browser globals (tests)." },
  { area: "Read-only XDrive API and Supabase", status: "BLOCKED", gates: { G01: "BLOCKED", G05: "BLOCKED", G06: "BLOCKED" }, evidence: "Awaiting credentials, schema, RLS and role tables." },
  { area: "Official brand palette and fonts", status: "IMPLEMENTED", gates: { G07: "PASS", G08: "PASS" }, evidence: "18 colours from xdrive-colour-system-v1.json and Inter 400–700 from xdrive-typography-v1.json in XDrive main. xdrive-typography-v1.css not found in main: local authority pending." },
];

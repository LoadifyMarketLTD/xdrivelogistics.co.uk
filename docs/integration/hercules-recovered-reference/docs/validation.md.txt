# Validation evidence

Verified 2026-12-06 on the Hercules development laboratory, demonstration
data only. Results are PASS, FAIL, NOT TESTED or BLOCKED. PASS is prototype
evidence and is not production acceptance.

## Gates G01–G08 (whole build)

The one-line criteria are prototype wording pending XDrive's official
G01–G08 acceptance criteria.

| Gate | Result | Basis |
|---|---|---|
| G01 Functional | PASS (prototype) | Primary actions work in every workspace |
| G02 Visual | PASS (prototype) | All 8 workspaces inspected at 1920px; key pages and job sheet at 375px (see below) |
| G03 UX | PASS (prototype) | Clear states, reasons, empty states, next actions |
| G04 Data integrity | PASS (unit tested) | Domain store rules |
| G05 Security and permissions | BLOCKED | Needs server authorisation and Supabase RLS |
| G06 End-to-end | BLOCKED | Needs XDrive backend and database |
| G07 Regression | PASS | 133 of 133 tests; V5 parity below |
| G08 Evidence and checkpoint | PASS | This document; version history |

## Automated tests (133 in 10 files)

| File | Tests | Covers |
|---|---|---|
| `src/lib/ops-store.test.ts` | 13 | Demo determinism, award, VAT table, scope |
| `src/domain/ops-lifecycle.test.ts` | 27 | Per-stop outcomes, evidence-based stages, invoicing gates, audit identity |
| `src/domain/diary.test.ts` | 11 | Sweep-line conflicts vs brute force |
| `src/domain/portability.test.ts` | 6 | Domain layer has no framework or browser dependency |
| `src/domain/ports.test.ts` | 8 | Adapter contract tests |
| `src/lib/export-samples.test.ts` | 8 | Real CSV, XLSX, PDF files written and read back; issuer footer per tenant |
| `src/components/data-table.test.tsx` | 7 | Sort, paging, empty state, toolbar, axe |
| `src/components/screens.test.tsx` | 8 | JobList (N7), ReasonDialog, SignaturePad, axe negative control |
| `src/components/pod-capture-dialog.test.tsx` | 7 | Session-only evidence, file validation, photo cap, honest location, axe |
| `src/routes/_app/-components/dashboards/dashboards.test.tsx` | 7 cases | Every workspace dashboard renders, no nested interactive elements, axe |

The `it.each` dashboard test counts once in the per-file `it` count but runs
7 cases.

## Accessibility

- axe-core 4.14.1 runs inside component tests (`src/test/screen-helpers.tsx`).
- A negative-control test proves the check reports real violations (missing
  label, unnamed button, image without alt), so a pass is meaningful.
- Server HTML of `/`, `/dashboard` and `/admin/audit` (signed out) scanned
  with axe in jsdom: 0 violations after N12.
- **Not covered automatically:** colour contrast (jsdom has no layout; checked
  visually), keyboard focus order across full pages, screen reader testing on
  devices. Signed-in pages are covered through component rendering, not full
  page HTML, because the laboratory session cookie is not available to scripts.

## Visual inspection (XDH-018)

Desktop 1920px, every navigation page of every workspace:

- Super Admin: platform health, companies (+360 sheet), drivers (+360 sheet), identity, approvals, inspector, audit, command centre, live map, alerts, compliance, finance, analytics, integrations, POD, loads, messenger, coverage.
- Company Admin: dashboard, marketplace, quotes, loads, jobs, fleet, availability, settings, compliance, diary, finance, messenger.
- Fleet Manager: dashboard, fleet (drivers and vehicles), jobs.
- Dispatcher: dashboard, diary (day, week, month), finance (correct "not part of workspace" gate).
- Broker: dashboard, loads, jobs, finance (empty state).
- Customer: dashboard, loads, tracking, finance (purchase ledger).
- Company Driver: dashboard, jobs, availability, compliance, POD (empty).
- Owner Driver: dashboard, alerts, jobs, quotes.
- Job sheet: Overview, Stops/POD, Lifecycle, Activity for a delivered two-drop job and a partially delivered job.

Mobile 375px: Compliance, Audit, driver dashboard, Jobs, Finance, Analytics,
job sheet (Stops, Activity).

Dialogs (Post load, POD capture, Reason) are verified by component tests
rather than screenshots, because the screenshot tool cannot open them.

## V5 parity (no valid V5 functionality lost)

Compared against the P0 baseline (`/tmp/r1-checkpoints/p0-baseline.tgz`) on
2026-12-06:

| Area | V5 | R1 | Result |
|---|---|---|---|
| Routes | all | all, none removed | PASS |
| Navigation entries | all | identical | PASS |
| Roles | 8 | 8 | PASS |
| Permissions | all | identical | PASS |
| Store commands | 26 | 31 (+arriveStop, completeStop, failStop, skipStop, setCharge) | PASS |
| Export entry points | ExportMenu ×9, document ×2, POD ×4 | identical, same pages | PASS |
| Audit filters | All, Allowed, Denied | + Recorded, Generated | PASS |
| `capturePod` | photo count and signature flag | real files and evidence metadata | Improved |

Files present in V5 and not in R1: six `src/lib/*` logic files moved to
`src/domain/` (same behaviour, now portable), and an unused theme toggle that
V5 never rendered. Intentional behaviour changes (not regressions): the 15%
broker margin, fixed 20% VAT, invented 365-day document expiry and
neighbour-only conflict check were removed under D7, D8, D13 and D17.

# Registers

R2 (XDH-020) registers: see [r2-registers.md](r2-registers.md).

Status values: **CLOSED** (fixed and verified in this build), **CLOSED
(values unconfirmed)** (mechanism fixed, business values await XDrive),
**PARTIAL**, **OPEN (needs XDrive platform)**, **BLOCKED** (external
dependency). Nothing that depends on an unconfirmed rule or an external
system is marked fully resolved.

## D1–D22 (XDH-013 defects, closed in R1 / XDH-017)

| # | Defect | Status | Evidence |
|---|---|---|---|
| D1 | No persistence | OPEN (needs XDrive platform) | Contract only: `OpsRepository` in `src/domain/ports.ts`. Nothing is stored. |
| D2 | Role chosen in the browser | OPEN (needs XDrive platform) | Every audit entry records `authorisedBy: "client_demo"`, never server-authorised. `?workspace=` deep link is a display preference only. |
| D3 | Full dataset in every browser | PARTIAL | Screens receive tenant-scoped data only (`scopeData`). Not a security boundary: real fix is Supabase RLS. |
| D4 | Multi-drop not handled per stop | CLOSED | Per-stop arrive, complete, failed, not delivered, in order, with reason. Failed, skipped, cancelled or unresolved stops never count as delivered. `ops-lifecycle.test.ts`. |
| D5 | Stages shown done without evidence | CLOSED | Stage done only with a recorded action, labelled generated history, or its own record; otherwise "Not recorded". Tested. |
| D6 | References allocated as max+1 | OPEN (needs XDrive platform) | `ReferenceAllocator` contract and tests. Demo uses max+1, safe in one session only. |
| D7 | VAT fixed at 20% | CLOSED (values unconfirmed) | Tax-code table in basis points, integer pence. Values UNCONFIRMED in `assumptions.ts`. |
| D8 | Invented 15% broker margin | CLOSED | No margin derived. Broker enters the customer charge; unpriced jobs cannot be invoiced. Tested. |
| D9 | Distances | PARTIAL | Labelled "estimated" behind `DistanceProvider`. No routing provider connected. |
| D10 | Simulated proof of delivery | PARTIAL | Real signature pad, camera input, device location. Evidence is session-only (`persisted: false`); storage not connected. |
| D11 | Payments | BLOCKED | Needs XDrive Stripe / Pay by Bank accounts. Readiness panel only. |
| D12 | Push, email, SMS | BLOCKED | Not connected. |
| D13 | Compliance rules | PARTIAL (needs XDrive input) | All rules UNCONFIRMED, shown but not enforced. |
| D14 | Audit filter matched on display name | CLOSED | Filters on stable ids. Tested. |
| D15 | Export defects | CLOSED | Real files generated and read back (see `samples.md`). Official fonts still missing. |
| D16 | Dead code | CLOSED | Unused theme files, `convex/hercules.ts`, stale config removed. |
| D17 | Conflict check (neighbours only) | CLOSED | Sweep-line overlap, compared against brute force in `diary.test.ts`. |
| D18 | Gate definitions | CLOSED (needs confirmation) | G01–G08 names used. One-line criteria are prototype wording until XDrive supplies the official criteria. |
| D19 | Thin tests | PARTIAL | 133 tests incl. screen-level and accessibility (XDH-018). End-to-end, database and RLS tests need XDrive's stack. |
| D20 | Map tiles | PARTIAL | Tile provider is configuration (`TileConfig`); OpenStreetMap, labelled not for production. |
| D21 | Audit recorded persona name | CLOSED | Stable actor id, signed-in account, role, authorisation source, source (recorded / generated). Tested. |
| D22 | Assumptions scattered in code | CLOSED (values unconfirmed) | One register with owners (`src/domain/assumptions.ts`), shown on the Coverage page. |

## N1–N6 (found and fixed during R1 / XDH-017)

| # | Defect | Fix | Evidence |
|---|---|---|---|
| N1 | Job sheet scrolled sideways at 375px | Tab row constrained | Visual, 375px. Superseded by N9. |
| N2 | Tracking and Jobs "Completed" treated POD-outstanding as delivered | Moved to Active; pure `job-filters.ts` | Regression test. |
| N3 | Driver stop buttons 32px on phones | 44px on mobile | Visual. |
| N4 | Portability test flagged the word "document" in text | Checks real global use, not words; not weakened | `portability.test.ts`. |
| N5 | PDF logo uncompressed (456 KB) | `compress: true`, one image alias (~80 KB) | `export-samples.test.ts` asserts one embedded image. |
| N6 | Sample invoice had an empty customer column | Fixed in sample data | Found by opening the file. |

## N7–N12 (found and fixed during XDH-018 closure)

| # | Defect | Fix | Evidence |
|---|---|---|---|
| N7 | Driver dashboard: Accept button nested inside the row button; React hydration error, invalid HTML | `JobList` renders trailing actions beside the open button | Hydration error gone (browser console); `screens.test.tsx` and `dashboards.test.tsx` assert no nested interactive elements. |
| N8 | Finance and Analytics overflowed horizontally at 375px (grid track `1fr` with a wide table) | `grid-cols-1` and `minmax(0,1fr)` | Visual, 375px. |
| N9 | Job sheet: "Activity" tab clipped on desktop; tab labels collided and badges overlapped the close button at 375px | Four equal tab columns, short label on mobile, header padding | Visual, desktop and 375px. |
| N10 | Stop cards squeezed address text beside the status badge at 375px | Badge stacks above the stop on mobile | Visual, 375px. |
| N11 | Table search boxes had a placeholder but no accessible name | `aria-label` and `type="search"` | `data-table.test.tsx` (role `searchbox` with name). |
| N12 | Sign-in screen content outside any landmark (axe `region`) | Wrapped in `<main>` | axe on server HTML of `/dashboard` and `/admin/audit`. |

Also corrected in XDH-018 (wording and empty states, not defects of
behaviour): singular/plural labels through one `plural()` helper; empty state
for "Workshop and roadworthiness"; Compliance toolbar wraps at 375px.

## Fiscal identity (XDH-018 instruction)

The company number `13171804` was hardcoded in the export footer, landing
footer and a test. It is now tenant configuration:

- `src/domain/issuer.ts`: `DocumentIssuer` type and `issuerFooter()`, which
  prints only fields supplied.
- `src/lib/tenant-config.ts`: identity of the single demo tenant (value
  carried over from the V5 reference). No VAT registration number has been
  supplied, so none is printed.
- PDF builders take the issuer as a dependency; a test proves another
  tenant's footer contains none of XDrive's identifiers.
- The same digits remain as the random seed of the demo generator only,
  where they carry no meaning.

# XDH-020 — R2 Remediation Registers

Status: **R2 IN PROGRESS — NOT RELEASE READY.** R1 is preserved at `/tmp/r1-checkpoints/r1-pre-r2.tgz` (133-test baseline). R2 test count: 157 passed, 0 skipped (13 files). Archives kept: `r2-checkpoint.tgz`, `r2-final.tgz`, and the validated R2 archive `/tmp/r1-checkpoints/r2-validated.tgz`.

Authority order used for every decision below: (1) XDrive main repository at SHA `2c9b7a14f8b96a59627a7e6945e265951dc8aa48`; (2) the official brand JSON files in main; (3) standard UK freight-exchange practice (functional reference only, no third-party branding); (4) an R2 engineering decision, recorded here and pending owner sign-off.

Basis labels in `src/domain/assumptions.ts`: `verified_main` (confirmed), `r2_decision` (not confirmed, owner sign-off pending), `unconfirmed`.

## C-01 to C-08 — Conflict reconciliation

| ID | Conflict | Resolution | Basis |
|---|---|---|---|
| C-01 | Collection photo: trading terms require one, main code allows zero | At least 1 photo required before "Loaded". The stricter evidence rule protects both parties in a dispute. | r2_decision |
| C-02 | Skipped or failed drops | Strict rule: a skipped or failed drop never counts as delivered. | r2_decision |
| C-03 | Partial delivery invoicing | Agreed price invoiced, flagged "Partial delivery", buyer must approve before payment. No proration is invented. | r2_decision |
| C-04 | Pay by Bank route | Offered through Stripe Checkout (dashboard payment method settings). Main sets no explicit method list. | r2_decision |
| C-05 | Award flow | Award sends a booking offer; carrier must accept (main `job_booking_offers`). Decline needs a reason and reopens the load. | verified_main |
| C-06 | New-buyer limits | 3 active commitments, £2,500 exposure until first paid invoice; Super Admin override with audited reason (≥5 chars). Migration 20260926181245. | verified_main |
| C-07 | VAT treatments | standard 20%, reduced 5%, zero_rated, reverse_charge, not_registered (`lib/invoiceVat.ts`). | verified_main |
| C-08 | Typography | Inter 400–700, status 13/18 semibold, metadata 12/16, body 16/24 (official JSON). The disputed 14/18 protected minimum is not enforced. | verified_main + r2_decision |

## D-01 to D-11 — Defects

| ID | Defect | R2 status | Evidence |
|---|---|---|---|
| D-01 | Award created a job with no carrier acceptance | FIXED: `offer_pending` stage, Accept/Decline panel | `ops-store.test.ts` |
| D-02 | No collection evidence before Loaded | FIXED: collection photos required | `collection-photos.test.tsx`, `ops-lifecycle.test.ts` |
| D-03 | POD photo range not enforced | FIXED: 1–10 photos plus signature | `ops-lifecycle.test.ts`, `pod-capture-dialog.test.tsx` |
| D-04 | Buyer limits missing | FIXED: checked on post, publish and award | `commercial.test.ts` |
| D-05 | Payment without buyer approval | FIXED: Approve step before Pay | `commercial.test.ts` |
| D-06 | Payment terms not on booking | FIXED: 0/7/14/30 days chosen on Post Load, carried to job and invoice | `commercial.test.ts` |
| D-07 | No due-date extension | FIXED: one +15 day extension | `commercial.test.ts` |
| D-08 | Placeholder VAT codes | FIXED: main VAT treatments | `portability.test.ts` |
| D-09 | Partial delivery blocked invoicing | FIXED per C-03 | `ops-lifecycle.test.ts` |
| D-10 | Unofficial colours and font | FIXED: 18 official tokens, Inter, official action pairs, 44 px stadium buttons | screenshots |
| D-11 | Role checks on new actions | FIXED: carrier admin / owner driver accept; buyer approves; Super Admin sets risk | `ops-store.test.ts` |

## Authority of business rules — verified versus R2 proposals

Each rule is labelled in the app (Coverage register, Finance, job sheet) with one of three bases. Only the first is XDrive authority.

| Basis | Meaning | Rules |
|---|---|---|
| **Verified in XDrive main** | Read in main at SHA `2c9b7a1` | VAT treatments (5), payment terms 0/7/14/30, default 14 days, one +15 day extension, new-buyer limits 3 / £2,500, risk reason ≥5 chars, POD 1–10 photos + signature |
| **R2 decision, not XDrive authority** | This lab's own proposal where main is silent or contradictory; applied, sign-off pending (G09) | C-01 collection photo ≥1; C-02 strict delivery rule; **C-03 partial delivery invoiced at the agreed price, flagged partial, buyer approval before payment, disputable, no proration**; C-04 Pay by Bank via Stripe Checkout dashboard |
| **Unconfirmed** | Placeholder default | default VAT code, max weight, payloads, 15-min slot, 9 h display limit, quote range, broker pricing, photo size, reference formats |

**Partial delivery (C-03) is not verified XDrive authority.** Main has no partial-delivery invoicing rule. The badge "Partial delivery · R2 rule", the export column "Partial delivery (R2 rule, not XDrive authority)" and an on-screen notice on Finance and on the job sheet state this.

## Business roles register (R2 decisions, owner sign-off pending)

| Who | Can do |
|---|---|
| Super Admin | Governs companies, verification and buyer risk. Excluded from the commercial page header. |
| Company Admin (buyer) | Posts loads, awards quotes, approves and pays invoices, extends once. |
| Company Admin / Owner Driver (carrier) | Accepts or declines booking offers, runs the job, issues invoices. |
| Owner Driver | Constructive reference workspace: one person is buyer of fuel, seller of capacity and driver. |
| Driver | Status updates, collection photos, POD capture. No pricing or invoicing. |

## G01–G09 — Integration gates

| Gate | Area | Status |
|---|---|---|
| G01 | Supabase system of record | NOT VALIDATED (no connection by instruction) |
| G02 | Hercules Auth ↔ main identity mapping | NOT VALIDATED |
| G03 | Stripe Connect checkout | NOT VALIDATED |
| G04 | Pay by Bank via Stripe | NOT VALIDATED |
| G05 | Evidence storage (photos, signatures) | NOT VALIDATED (session-only in R2) |
| G06 | GPS / live tracking | NOT VALIDATED |
| G07 | Email and notifications | NOT VALIDATED |
| G08 | Accounting export (Xero/Sage) | PARTIAL: CSV files are real; no sync |
| G09 | Owner sign-off of R2 decisions | PENDING |

## Local authority dependencies

Workspace V3, Super Admin pack, Flutter sources, Finance pack and `xdrive-typography-v1.css`: **NOT FOUND IN AUDITED MAIN — LOCAL AUTHORITY PENDING.** R2 does not invent their content.

## Workspace inventory (verified on screen, 2026-12-06)

Opened with `/<path>?workspace=<role>` at 1440×900 (driver at 375×812). Every screen carries the DEMO DATA label.

| Workspace | Demo company | Landing screen | Commercial actions | Result |
|---|---|---|---|---|
| Owner Driver | Walsh Transport | Dashboard: matching loads, quotes, win rate, jobs, unpaid, rating | Post load, quote, accept offer, invoice | Renders |
| Company Admin | Pennine Express Ltd | Dashboard: win rate, jobs, receivables, overdue, compliance, revenue trend | Post load, award, accept, invoice, approve, pay | Renders (chart loads in the browser) |
| Fleet Manager | Pennine Express Ltd | Fleet utilisation, workshop, driver board | None (operational) | Renders |
| Dispatcher | Pennine Express Ltd | Allocation queue, exceptions, live map | None (operational) | Renders; live map verified |
| Broker | Northgate Freight Brokers | Quotes to review, shipments, margin (shown "Unavailable" when unpriced) | Post load, award, set customer charge | Renders |
| Customer | Halden Retail Group | Quotes to decide, shipments, invoices to pay | Post load, award, approve, pay | Renders |
| Company Driver | Pennine Express Ltd | Mobile: current job, next stop, POD | None (no prices) | Renders; bottom navigation |
| Super Admin | XDrive Logistics Ltd | Company register, 360 view, Buyer risk panel | Clear / Restrict / Block buyer, verification | Renders; Buyer risk panel verified |

## New defects found in R2 validation

| ID | Defect | Status | Evidence |
|---|---|---|---|
| N-01 | Demo invoices could be issued, approved or paid after the demo clock (approval dated 7 Dec on 6 Dec), found by checking the exported CSV | FIXED: events capped before "now" | regression test in `export-samples.test.ts` |
| N-02 | 35 non-primitive files used raw Tailwind palette classes instead of the official tokens | FIXED: 148 classes mapped to `xd-*` tokens; small amber/teal text uses darker derived shades #8A5A00 / #0B746B for contrast. Remaining: shadcn `ui/` primitives (neutral greys) and 6 slate classes (UK number plate, neutral chips) | colour scan returns 0 outside `ui/`; screenshots |
| N-03 | The Diary-style commercial header is not yet universal across all screens | OPEN (P2) | screenshots |
| N-04 | Load alert settings (radius 5–300 mi, default 30; location age 15–360 min, default 120) not built | OPEN (P1) | not in UI |
| N-05 | Private groups and direct-target posting not built | OPEN (P1) | not in UI |
| N-06 | Dialogs (Post Load, POD, offer accept) cannot be captured by the screenshot tool | ACCEPTED: covered by component tests | `screens.test.tsx`, `pod-capture-dialog.test.tsx` |
| N-07 | Analytics showed network-wide demo totals (£1m, 3,166 jobs) to a single tenant as its own results | FIXED: labelled "Network …" with an explicit note for every non-Super-Admin workspace | screenshot owner_driver /analytics |
| N-08 | Super Admin jobs page titled "My Jobs" | FIXED: "Booking Inspector" | screenshot |
| N-09 | Mobile Diary toolbar clipped the status filter and search | FIXED: toolbar wraps at full width | screenshot 375 px company_driver |
| N-10 | Mobile Messenger thread overflowed horizontally | FIXED: min-width guards, truncation, word break | screenshot 375 px customer |
| N-11 | Coverage register printed payment terms as "undefined 0%" | FIXED: plain numbers shown "0, 7, 14, 30" | screenshot |
| N-12 | Coverage register was stale: palette row BLOCKED; Finance row said partial deliveries "cannot be invoiced", contradicting C-03 | FIXED: rows match R2 and label C-03 / C-04 as R2 decisions | screenshot |
| N-13 | KPI labels truncated on mobile ("COMPLIANCE …") | FIXED: labels wrap to two lines | screenshot 375 px |
| N-14 | Empty Finance ledger said "Try a different search" when no invoice exists; Fleet description claimed the whole network | FIXED: specific empty state; tenant wording | screenshot broker /finance |
| N-15 | Pay by Bank note said "Engineering decision" instead of the standard R2 label | FIXED: shows "R2 decision, not XDrive authority" | screenshot |

## Export checks (real files, read back by tests)

| File | Format check | Content check |
|---|---|---|
| `invoices-sample.csv` | UTF-8 with BOM | numbers stay numeric; formula injection neutralised |
| `invoices-sample.xlsx` | Excel 2007+ zip | worksheet and styles parts present |
| `invoices-sample.pdf` | PDF 1.3, 4 pages | header, footer, page X of Y and demo note on every page |
| `pod-sample.pdf` | PDF 1.3, 1 page | states evidence is session-only, never "Stored" |
| `r2-purchase-ledger-sample.csv` | UTF-8 with BOM | VAT treatment, Buyer approved, Partial delivery columns |

Files are written to `/tmp/r1-samples/` on every test run.

## Visual evidence (R2)

Screenshots captured 2026-12-06 (desktop 1440 px and mobile 375×812), all rendering with the DEMO DATA label:

- **Dashboards:** all 8 workspaces.
- **Owner Driver:** live map, alerts, messenger, marketplace, loads, quotes, jobs, diary, tracking, POD, fleet, availability, finance, compliance, analytics, settings, coverage.
- **Company Admin:** command centre, integrations, finance. **Fleet Manager:** dashboard, fleet (drivers / vehicles tabs), availability, compliance. **Dispatcher:** diary week view, tracking, POD.
- **Broker:** my loads, finance (empty ledger). **Customer:** my loads, settings. **Super Admin:** platform health, companies + 360, drivers, identity, approvals, inspector, audit, finance, booking inspector.
- **Mobile:** owner-driver dashboard, marketplace, jobs, compliance; customer finance, messenger, tracking, coverage; driver diary, availability; fleet; broker settings and loads; Super Admin companies and approvals.
- Retested after fixes N-07 to N-15. Sheets and dialogs (job sheet, load detail, driver 360, Post Load, POD) are evidenced by component tests (N-06).

## Consolidated question request — to the Recovery & Integration Master

One request. Each item lists the R2 default already built, so nothing waits on the answer.

1. **G09 sign-off:** confirm or reverse the four R2 decisions C-01 (collection photo ≥1), C-02 (strict stops), C-03 (partial delivery at agreed price with buyer approval), C-04 (Pay by Bank via Stripe Checkout).
2. **Local authority files:** supply Workspace V3, the Super Admin pack, the Flutter sources, the Finance pack and `xdrive-typography-v1.css`, or confirm they are superseded by main.
3. **Compliance rules (D13):** confirm the document types, expiry warnings and which ones block bookings. R2 shows them without enforcing.
4. **Typography minimum:** confirm whether the 14/18 protected minimum applies. R2 follows the official JSON (13/18 status, 12/16 metadata).
5. **Integration order for G01–G08:** confirm the sequence. R2 assumes Supabase (G01) and identity mapping (G02) first, then Stripe (G03–G04), evidence storage (G05), GPS (G06), notifications (G07), accounting (G08).

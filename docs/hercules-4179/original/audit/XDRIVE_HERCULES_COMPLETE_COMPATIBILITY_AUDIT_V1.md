# XDRIVE ↔ HERCULES R1 — Complete Compatibility Audit V1 (XDH-019)

Status: **READ-ONLY INVESTIGATION. NOT RELEASE READY. NOT PRODUCTION ACCEPTANCE.**
Date: 2026-12-06. Author: Hercules R1 laboratory agent.

> **R2 update (XDH-020, 2026-12-06):** sections 1–14 are the R1 record and stay unchanged as evidence. Section 15 records what R2 changed. The full R2 registers are in [`docs/r2-registers.md`](../r2-registers.md). R2 is **NOT RELEASE READY**.

Truth-mode legend used throughout:

- **[SRC]** verified by reading the cited source file at the pinned commit.
- **[RUN]** verified by executing something (only the Hercules R1 test suite was executed).
- **[INF]** inference from source; not executed against a database or browser.
- **[NV]** not verified.

No XDrive code was executed, no database was queried, no XDrive page was
rendered. Every XDrive statement below is **source inspection only**.

---

## 1. Repository and commit authority

| Item | Value |
|---|---|
| Repository | `LoadifyMarketLTD/xdrivelogistics.co.uk` |
| Branch | `main` (authorised: strict read-only) |
| Pinned commit | `2c9b7a14f8b96a59627a7e6945e265951dc8aa48` (2026-12-06T10:07:58Z, "Normalize register audit test whitespace") |
| Access used | GitHub file/directory reads, code search, commit list. **No** branch, commit, PR, push, merge, deploy. |
| Governance read | `AGENTS.md`, `docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md`, `OWNER_DECISIONS_REGISTER.md`, `GLOBAL_QUALITY_GATES.md`, `RELEASE_POLICY.md`, `AGENT_ENTRY_CHECKLIST.md` |
| Hercules R1 baseline | Hercules lab `main`, 133/133 tests [RUN, 2026-12-06 17:07] |

Authority order (from `XDRIVE_GLOBAL_CONSTITUTION.md`) [SRC]: owner authorisation →
constitution/owner decisions/protected invariants → project directive →
**current MAIN contracts and verified implementations** → external references.
Hercules R1 sits below MAIN. Where they differ, **MAIN wins**.

## 2. Architecture map

### 2.1 XDrive (authoritative) [SRC]

| Layer | Implementation | Evidence |
|---|---|---|
| Web framework | Next.js App Router, React, TypeScript | `next.config.mjs`, `app/`, `middleware.ts`, `tsconfig.json` |
| Styling | Tailwind + global CSS; brand tokens in `public/brand/` | `tailwind.config.js`, `app/globals.css` |
| Backend | Next.js API routes (`app/api/**`) + Supabase RPCs/triggers | `app/api`, `supabase/migrations/*` |
| Database | Supabase PostgreSQL, ~465 migrations, PostGIS | `supabase/migrations/` (listed in full) |
| Auth | Supabase Auth; profile + `company_memberships` resolve workspace | `lib/authSession.ts`, `lib/workspaceRole.ts`, `lib/roleCapabilities.ts` |
| Authorisation | Route capability matrix (fail-closed) + RLS + SECURITY DEFINER RPCs with explicit grants | `lib/roleCapabilities.ts` `ROUTE_REQUIREMENTS`, many `harden_*`/`*_rls*` migrations |
| Storage | Supabase Storage buckets with object-path RLS | `032_storage_buckets.sql`, `20260830184500_repair_storage_object_path_rls.sql` |
| Realtime | Supabase Realtime (diary, notifications) | `lib/diary/companyDiaryRealtime.ts`, `20260820112500_notification_realtime_publication.sql` |
| Payments | Stripe Billing (membership) + **Stripe Connect direct charge** (transport) | `lib/commercialBilling.ts`, `__tests__/stripeConnectDirectChargeContract.test.ts` |
| Hosting | Netlify (`@netlify/plugin-nextjs`), canonical-site ignore guard, release gate script | `netlify.toml`, `scripts/netlify-ignore-foreign-site.mjs` |
| CI | **GitHub Actions disabled by policy**; local PowerShell gates | `AGENTS.md` §1, `docs/disabled-github-actions/` |
| Tests | Vitest (`__tests__/`, ~600 files), Playwright (`e2e/`), SQL RLS checks | `vitest.config.ts`, `playwright.config.ts`, `supabase/rls_regression_checks.sql` |
| Mobile | Fresh PWA (`app/driver-pwa-fresh`), reserve PWA, `/m/driver`, Flutter (external repo) | `lib/roleCapabilities.ts` route list, `docs/driver-pwa-api-contract.md` |

### 2.2 Hercules R1 (laboratory) [SRC][RUN]

TanStack Start + React 19 + Convex (only a `users` table) + Hercules Auth. All
operational data is **generated demo state in browser memory**. Portable
domain layer in `src/domain/` (pure TypeScript, enforced by
`portability.test.ts`). Adapter contracts in `src/domain/ports.ts`.

### 2.3 Structural compatibility verdict

R1's **runtime** (TanStack/Convex/Hercules Auth/Cloudflare) is
**INCOMPATIBLE** with XDrive infrastructure and must **not** be integrated.
Per XDH-019 §05, nothing in this report proposes replacing Supabase, Next.js
or Netlify. The only candidates for reuse are **pure functions and tests**
from `src/domain/` and `src/lib/export-*`, and only after adaptation to XDrive
contracts (see §10).

## 3. Workspace and module inventory

Source: `lib/workspaceRole.ts` (`WorkspaceRole`, capability sets, nav
definitions) and `lib/roleCapabilities.ts` (`ROUTE_REQUIREMENTS`) [SRC].

### 3.1 XDrive workspace roles (13) vs R1 roles (8)

| XDrive `WorkspaceRole` | Route prefix | R1 equivalent | Mapping |
|---|---|---|---|
| `platform_owner` | `/super-admin` | `super_admin` | name differs |
| `company_owner` | `/admin` | — | **MISSING** in R1 |
| `company_admin` | `/admin` | `company_admin` | equivalent |
| `carrier_admin` | `/admin` | — | **MISSING** |
| `fleet_manager` | `/admin` | `fleet_manager` | capability sets differ (§7) |
| `dispatcher` | `/admin` | `dispatcher` | capability sets differ (§7) |
| `finance` | `/admin/finance/*` | — | **MISSING** |
| `compliance` | `/admin/documents/*` | — | **MISSING** |
| `viewer` | `/admin` (read only) | — | **MISSING** |
| `broker` | `/broker` | `broker` | membership subroles missing |
| `customer` (surface `shipper`) | `/customer` | `customer` | membership subroles missing |
| `owner_driver` | `/driver` | `owner_driver` | equivalent surface |
| `driver` | `/driver` (execution only) | `company_driver` | name differs |

XDrive additionally narrows Customer/Broker by **membership role**
(`owner`/`admin`/`dispatcher`/`member`/`viewer`, unknown → fail closed)
in `hasWorkspaceCapabilityForContext` [SRC]. R1 has no membership layer.

### 3.2 Capabilities

XDrive: 31 `WorkspaceCapability` values (`platform.manage` … `settings.manage`) [SRC].
R1: 19 `Permission` values in `src/domain/roles.ts` [SRC]. No 1:1 naming.

### 3.3 Route inventory (partial)

`ROUTE_REQUIREMENTS` registers every protected prefix; unknown protected
routes **fail closed** [SRC]. Inspected in full for `/broker`, `/customer`
(32 entries) and `/driver` (40 entries); `/admin` and `/super-admin` were
inspected through nav definitions only (file truncated at read).
**Page-by-page/tab-by-tab inspection of every XDrive workspace was not
completed** in this pass: XDrive `app/` has 66 top-level route directories
and no XDrive page was rendered [NV]. Super Admin: analysis only, no detail
beyond the nav and `platform_owner` gate.

## 4. Business rules register (authoritative XDrive rules)

| ID | Rule | XDrive source | Status |
|---|---|---|---|
| BR-01 | Payment terms are exactly **Pay now / 7 days / 14 days / 30 days**; default **14 days**; no 45/60 | `app/config/company.ts`, `lib/invoicePaymentTerms.ts`, migration `20261114092953_allow_seven_day_payment_terms_finance.sql` (supersedes `20260820105000` which had no 7 days) | CONFIRMED [SRC] |
| BR-02 | One exceptional **+15 day** extension per invoice, owner/admin/finance only, reason ≥10 chars, actor + time recorded, irreversible, service-role path only | `20260820105000_…special_extension.sql` `extend_invoice_due_date_special` | CONFIRMED [SRC] |
| BR-03 | Due date = invoice date + base days + extension, enforced by trigger | same, `fn_guard_xdrive_invoice_payment_contract` | CONFIRMED [SRC] |
| BR-04 | VAT treatments: `standard` 20%, `reduced` 5%, `zero_rated` 0%, `reverse_charge` (5/20 disclosed, excluded from payable), `not_registered` 0% | `lib/invoiceVat.ts`, `20260820105500_canonical_invoice_vat_treatments.sql` | CONFIRMED [SRC] |
| BR-05 | Reverse charge is **never** a company default; requires buyer VAT number | same migration | CONFIRMED [SRC] |
| BR-06 | Treatment derives from issuer VAT registration: no VAT number ⇒ `not_registered` | same migration, trigger `fn_guard_xdrive_company_vat_settings` | CONFIRMED [SRC] |
| BR-07 | VAT rounding: `round(net × rate / 100, 2)` per invoice; issuer and customer VAT numbers **snapshotted** on the invoice | same migration | CONFIRMED [SRC] |
| BR-08 | XDrive takes **£0 job commission, £0 booking fee**; transport paid by Stripe Connect **direct charge** to the supplier; XDrive never holds transport funds | `lib/commercialBilling.ts` `COMMERCIAL_PAYMENT_MODEL`; `stripeConnectDirectChargeContract.test.ts` | CONFIRMED [SRC] |
| BR-09 | Membership plans (monthly, pence): Owner Driver 2999, Customer/Shipper 2999, Small Carrier 5999, Broker 7999, Growing Carrier 12999, Fleet 24999; 3-month trial | `lib/commercialBilling.ts` | CONFIRMED [SRC] |
| BR-10 | Broker margin/resale price is the broker's own responsibility, distinct from the **immutable carrier rate**; no platform margin formula | `lib/legal/roleTradingTerms.ts` broker_terms; `job_commercial_agreements` immutability trigger | CONFIRMED [SRC] |
| BR-11 | Buyer pays carrier per accepted terms, **not conditional** on being paid by its own customer; per-award payment acknowledgement recorded | `roleTradingTerms.ts`; `20260926123823_buyer_payment_obligation_acknowledgement.sql` | CONFIRMED [SRC] |
| BR-12 | New transport buyer limits: max **3** active commitments, **£2,500** outstanding exposure, unless Platform Owner reviews; enforced at publish and award | `20260926181245_transport_buyer_exposure_controls.sql` | CONFIRMED [SRC] |
| BR-13 | One active quote per company (or independent identity) per job | `20260729162000_marketplace_single_active_quote_per_identity.sql` | CONFIRMED [SRC] |
| BR-14 | Award is pending until the carrier **explicitly accepts** final booking terms | `roleTradingTerms.ts`, `20260926122647_booking_offer_carrier_acceptance.sql` | CONFIRMED [SRC] |
| BR-15 | Job status transition table (draft→posted→quoted→awarded→allocated→accepted→on_my_way→on_site_pickup→loaded→in_transit→on_site_delivery→delivered→completed; invoiced→paid; cancel/dispute from most states) with audited driver-undo | `20261031142301_optional_pickup_evidence_database_gates.sql` `fn_jobs_mvp_guardrails` | CONFIRMED [SRC] |
| BR-16 | `delivered` requires ≥1 delivery photo or POD document | same | CONFIRMED [SRC] |
| BR-17 | `completed` requires persisted POD row, `pod_generated`, timestamp, ≥1 photo, **drawn** signature, recipient name | `20261006160226_enforce_complete_pod_before_completed.sql`, `lib/jobs/podCompletion.ts` | CONFIRMED [SRC] |
| BR-18 | A typed name is **never** a signature | `podCompletion.ts` `hasStoredSignature` | CONFIRMED [SRC] |
| BR-19 | `loaded` requires a verified collection handover; collection photos optional at DB level, max 10 | `20261031142301…`, `20261027231500_optional_pickup_photos_mandatory_handover.sql` | CONFIRMED [SRC] — **conflict, see C-02** |
| BR-20 | Per-stop: delivery stop needs outcome "Completed Delivery", Received By, Left At, item count ≥1, Delivered On (≤5 min future), drawn signature, ≥1 photo (final stop may reference canonical final POD) | `lib/jobs/driverStopExecution.ts` `parseStopCompletion` | CONFIRMED [SRC] |
| BR-21 | Delivery exception taxonomy: Incorrect Goods, Incorrect Address, Job Cancelled, Delivery Refused, No Unloading Facilities, Damaged Goods | `driverStopExecution.ts` `DELIVERY_OUTCOMES` | CONFIRMED [SRC] |
| BR-22 | Cancellation requires instructing party, channel, reason ≥5 chars, goods-in-custody disposition and address where relevant | `driverStopExecution.ts` `parseStopCancellation` | CONFIRMED [SRC] |
| BR-23 | Stop transitions: pending→en_route→arrived→completed; cancel from pending/en_route/arrived; **`skipped` is legacy and not terminal for driver progression** | `driverStopExecution.ts` `canDriverTransitionStop`, `isTerminalStopStatus` | CONFIRMED [SRC] — **conflict, see C-01** |
| BR-24 | Diary schedule overlap is **advisory, never a hard block** (since 2026-10-04) | `20261004184600_disable_hard_driver_vehicle_double_booking_guard.sql` | CONFIRMED [SRC] |
| BR-25 | Complete allocation = driver **and** vehicle; driver-only presents as "awarded" | `lib/jobs/workspaceJobStage.ts` | CONFIRMED [SRC] |
| BR-26 | Diary tabs per role (customer: All/Open/Awaiting Award/Awarded/…; driver: All/Accepted/In Progress/Completed/Cancelled) | `lib/diary/canonicalDiary.ts` | CONFIRMED [SRC] |
| BR-27 | Quote stages: draft/submitted/viewed/shortlisted/accepted/unsuccessful/withdrawn/expired/archived, perspective-specific tabs | `lib/quotes/canonicalQuote.ts` | CONFIRMED [SRC] |
| BR-28 | Invoice statuses Draft/Sent/Overdue/Paid/Disputed/Cancelled; payment statuses unpaid/partially_paid/paid/overdue/disputed/refunded; `void`⇒Cancelled | `lib/invoiceStatus.ts` | CONFIRMED [SRC] |
| BR-29 | Credit notes are negative (document_type `credit_note` or credit/refund/reversal markers) | `lib/brokerFinance.ts` | CONFIRMED [SRC] |
| BR-30 | Invoice numbers `INV-YYYYMM-NNN` per company, server-allocated under advisory lock | `20260927150500_harden_invoice_number_authority.sql` | CONFIRMED [SRC] |
| BR-31 | Public member/company ID `XD-NNNNNN`, global sequence, immutable; never the Companies House number | `20260909110900_…`, `20260920193000_lock_xdrive_identity.sql` | CONFIRMED [SRC] |
| BR-32 | Document approval: approved/verified/valid/compliant/active and not expired (end-of-day UTC); "expires soon" = within **30 days** | `lib/companyDocumentAssessment.ts` | CONFIRMED [SRC] |
| BR-33 | Required documents per account type (company registration, vehicle insurance, driving licence, right to work); conditional: PL, GIT, EL, operator licence, VAT registration, CPC, visa, proof of address | `20260929094000_align_onboarding_documents_with_uk_requirements.sql` | CONFIRMED [SRC] |
| BR-34 | CPC required **only** where `vehicle_requires_driver_cpc(vehicle_type, max_weight_kg, zero_emission)`; driving licence satisfies proof of address for owner drivers | `20260909104357_require_cpc_only_for_heavy_owner_driver_vehicle.sql` | CONFIRMED [SRC] (function body not read) |
| BR-35 | Publish to exchange and execution states are blocked by `company_compliance_issues(company, 'publish'/'execution')` | `fn_jobs_mvp_guardrails` | CONFIRMED [SRC] (function body not read) |
| BR-36 | Finance CSV: formula guard skips numeric strings; every cell quoted | `lib/finance/safeFinanceCsv.ts` | CONFIRMED [SRC] |
| BR-37 | Vehicle taxonomy: 24 canonical size slugs (bicycle … artic_44t_double_deck); specialist capabilities excluded from size ranges | `lib/vehicleSizeRange.ts` | CONFIRMED [SRC] |
| BR-38 | Loads, direct bookings, private groups, load alerts, smart alerts, return journeys, GPS/telematics, notifications, messenger | Migrations `20261009090340_add_direct_booking_targets`, `20261009160000_private_network_groups`, `20260829193038_driver_load_alerts_foundation`, `20260829192805_telematics_location_source_foundation`, `071_notification_architecture` | EXISTS, **rules not extracted** [NV] |

## 5. Database and security contract register [SRC]

| Contract | Detail |
|---|---|
| Core tables observed | `jobs`, `job_stops`, `job_bids`, `job_booking_offers`, `job_commercial_agreements` (immutable), `invoices`, `invoice_payment_history`, `proof_of_delivery`, `companies`, `company_settings`, `company_memberships`, `company_documents`, `driver_identity_documents`, `compliance_document_requirements`, `profiles`, `drivers`, `vehicles`, `transport_buyer_risk_controls/events`, `owner_audit_log` |
| `job_stops` | Fail-closed: RLS on, **no client policies**, all access via server routes scoped through parent job; `unique(job_id, sequence)`; `handover jsonb` per stop |
| Stop status conflict | DB check constraint: `pending/arrived/completed/skipped` (`20260829192913`); TS layer: `pending/en_route/arrived/completed/cancelled/skipped`. **See C-01** |
| Immutable ledger | `fn_lock_commercial_agreement` raises on any update/delete; amendments via separate table |
| Audit identity | `payment_extended_by uuid` deliberately has no FK so audit survives user deletion; `owner_audit_log.actor_user_id NOT NULL` (`077_enforce_actor_user_id_not_null.sql`) |
| SECURITY DEFINER hygiene | Explicit `REVOKE … FROM PUBLIC, anon, authenticated`, `SET search_path` locked (`20260827070000_lock_custom_function_search_paths.sql`) |
| Concurrency | Advisory locks for invoice numbering and (disabled) resource reservation |
| Storage | Object-path RLS; stop evidence prefix `{companyId}/{jobId}/stops/{stopId}/{photos|damage|documents|signature}/` (`driverStopExecution.ts`) |
| RLS regression | `supabase/rls_regression_checks.sql`, many `*FreshSchemaContract.test.ts` |

Not inspected: full RLS policy text per table, Edge Functions
(`supabase/functions/`), `database/schema.sql`. **No sanitised schema dump was
produced**; this register is derived from migrations read, not from the live
database [NV].

## 6. Official design system register [SRC]

| Item | Value | Source |
|---|---|---|
| Identity | Light only | `docs/design-system/XDRIVE_OFFICIAL_COLOUR_SYSTEM_V1.md`, owner decision XD-001 |
| Colours (18) | deepNavy `#0A234F`, primaryBlue `#0B2F6B`, royalBlue `#0E3FA9`, actionBlue `#1D57D8`, xdriveGold `#F5A300`, premiumGold `#D4AF37`, actionGreen `#16A34A`, deepGreen `#1F7A3D`, lightGreen `#4CAF50`, dangerRed `#C62828`, warningAmber `#F59E0B`, trackingTeal `#0D9488`, pureWhite `#FFFFFF`, lightCanvas `#F4F6F8`, softGrey `#E5E7EB`, charcoal `#1A1F2B`, primaryText `#1F2937`, secondaryText `#4B5563` | `public/brand/xdrive-colour-system-v1.json` |
| Action pairs (current) | Primary royalBlue/white; **Commercial gold/navy (Quote Now, Submit Quote, Invoice)**; Positive deepGreen/white (Accept, Complete Stop, Submit POD); Danger red/white; Secondary white/navy outline; View Map royalBlue | JSON + `XDRIVE_OFFICIAL_DESIGN_SYSTEM_V1.md`, decision XD-002 |
| Conflict | The `.md` colour spec still shows green Quote Now and navy View Map; JSON + design-system doc + XD-002 supersede it | OWNER_DECISIONS_REGISTER "Open conflicts" |
| Typography | **Inter** 400/500/600/700 via `@fontsource/inter` 5.2.8 (OFL), SHA-256 hashes listed | `public/brand/xdrive-typography-v1.json` |
| Type tokens (17) | displayKpi 32/40/700 · commercialPrice 28/36/700 · pageTitle 24/32/700 · sectionTitle 20/28/600 · cardTitle 18/24/600 · routeTitle 18/24/600 · operationalValue 16/24/500 · bodyPrimary 16/24/400 · formInput 16/24/400 · primaryAction 16/24/600 · secondaryAction 14/20/600 · formLabel 14/20/500 · bodySecondary 14/20/400 · navigationTab 14/20/600 · status 13/18/600 · bottomNavigation 12/16/500 · metadata 12/16/400 | same |
| Protected minima | Operational body/labels ≥14/18, section 16/20, page 20/26, navbar 13/600 only exception | `AGENTS.md` §4 |
| Conflict | Typography JSON metadata 12/16 vs protected minimum 14/18 for operational metadata | **C-04** |
| Spacing (9) | 4, 8, 12, 16, 20, 24, 32, 40, 48 px | typography JSON |
| Geometry | Action controls full pill (9999px); Quote Now reference height 44px; adaptive height allowed | JSON |
| Diary page header | Universal commercial page-header reference (owner instruction); implementation file not located in this pass [NV] |
| `xdrive-typography-v1.css` | **Not found** by code search (only `.json` exists) | **C-05** |

## 7. Hercules R1 compatibility matrix

Classification per XDH-019 §07. Every row: R1 file → XDrive source.

| ID | Area | R1 file | XDrive authority | XDrive behaviour | R1 behaviour | Difference / impact | Class |
|---|---|---|---|---|---|---|---|
| X-01 | Payment terms | `src/domain/assumptions.ts` `paymentTermsDays=30`; `ops-store.ts:477` | BR-01..03 | 4 named terms, default 14, +15 once | Single number, 30 days, unconfirmed | Wrong default; no term per job/invoice; no extension. Data integrity: due dates incorrect vs XDrive | **REQUIRES ADAPTATION** |
| X-02 | VAT | `assumptions.ts` taxCodes, `vatFor()` | BR-04..07 | 5 treatments, driven by issuer VAT registration, reverse charge excluded from payable, VAT numbers snapshotted | 3 codes (UK_STANDARD/UK_ZERO/OUTSIDE_SCOPE), integer pence, basis points | No reduced, reverse-charge or not-registered; `OUTSIDE_SCOPE` has no XDrive equivalent. R1's integer-pence arithmetic is safer than numeric(12,2) but rounding results must match | **REQUIRES ADAPTATION** |
| X-03 | Broker pricing | `src/domain/pricing.ts`, `Job.chargePence` | BR-08, BR-10 | No platform margin; carrier rate immutable; broker resale is broker's own | No margin derived; broker enters charge; unpriced jobs not invoiceable | Conceptually aligned. XDrive has `margins.view` capability and immutable agreement table R1 lacks | **COMPATIBLE** (principle) |
| X-04 | Job lifecycle | `src/domain/lifecycle.ts` `JOB_FLOW`, `types.ts` `JobStatus` | BR-15 | 13+ raw statuses incl. `posted/quoted/awarded/allocated/accepted/on_my_way/on_site_pickup/loaded/on_site_delivery/completed/invoiced/paid/disputed`, driver undo | 15 statuses with different names (`awaiting_driver`, `to_collection`, `at_collection`, `collected`, `pod_pending`, `partially_delivered`, `failed_collection`, `failed_delivery`) | Names and states differ; R1 has `partially_delivered`/`failed_*` which XDrive models as exceptions/cancellations; R1 has no `completed`, `disputed`, undo. Using R1 names against XDrive data would mis-classify | **INCOMPATIBLE** (as is) |
| X-05 | Stop outcomes | `lifecycle.ts` `deriveOutcome`, `ops-store.ts` failStop/skipStop | BR-20..23 | Stop: pending/en_route/arrived/completed/cancelled (+legacy skipped, not terminal); exceptions via 6 named outcomes + structured cancellation | Stop: pending/arrived/completed/failed/skipped/cancelled; free-text reason ≥3 chars; `skipped` **is** terminal and counts as resolved | R1 treats `skipped` as a resolved outcome; XDrive explicitly does not. R1 `failed` status does not exist in XDrive. R1 reason rule is weaker than XDrive's | **DEFECTIVE** vs authority (D-01) |
| X-06 | Never delivered unless completed | `deriveOutcome` | BR-20, `webStopFinalization.ts` | Final when no non-terminal stop remains | Same principle; failed/skipped never count as delivered | Principle aligned; terminal set differs (see X-05) | **COMPATIBLE** (principle) |
| X-07 | POD evidence | `ops-store.ts` capturePod, `pod-evidence.ts` | BR-16..18, BR-20 | Drawn signature **and** ≥1 photo (max 10) **and** recipient; Received By, Left At, item count, Delivered On; POD review states approved/rejected/missing_requested | Signature required (assumption), photos optional (max 6), recipient name; no Left At, item count, Delivered On; no review states | R1 accepts a POD with zero photos; XDrive rejects it. Max photos 6 vs 10 | **DEFECTIVE** vs authority (D-02) |
| X-08 | Collection evidence | `lifecycle.ts` `at_collection→collected` | BR-19 | Verified handover required before `loaded` | No handover required | Missing gate | **MISSING** |
| X-09 | Diary conflicts | `src/domain/diary.ts` sweep line | BR-24, BR-25 | Overlap is **advisory**; hard guard disabled | Sweep-line detection, shown as "double-booked" warning, **not** blocking | Advisory semantics match. R1 algorithm (nested/multi/long-over-short, brute-force verified) has no XDrive counterpart now that the trigger is disabled | **SUPERIOR — EVIDENCE REQUIRED** |
| X-10 | Diary conflict window | `diary.ts` `jobInterval` | disabled `guard_job_resource_double_booking` | Window = pickup→delivery, else pickup+`job_distance_minutes`; active execution always conflicts | collection→max(delivery, ETA); executing states not special-cased | Window rule differs | **REQUIRES ADAPTATION** |
| X-11 | Diary tabs | `src/routes/_app/diary.tsx` filters | BR-26 | Role-specific canonical tabs | all/unassigned/live/done/conflicts | Different taxonomy | **REQUIRES ADAPTATION** |
| X-12 | Quote lifecycle | `types.ts` `QuoteStatus` | BR-13, BR-27 | 9 stages, poster/bidder tabs, one active per identity | 4 statuses, one live quote per party per load | Uniqueness rule aligned; stage model incomplete | **REQUIRES ADAPTATION** |
| X-13 | Award | `ops-store.ts` acceptQuote | BR-11, BR-12, BR-14 | Award → booking offer → carrier explicit acceptance; per-award payment acknowledgement; buyer risk limits | Award immediately creates booking; no carrier acceptance, acknowledgement or exposure limit | Missing commercial controls | **MISSING** |
| X-14 | Allocation | `ops-store.ts` assignDriver | BR-25 | Driver + vehicle; driver accepts explicitly | Driver + their vehicle; owner-driver self-assign = accept | Aligned | **COMPATIBLE** |
| X-15 | Invoice statuses | `types.ts` `InvoiceStatus` | BR-28, BR-29 | Draft/Sent/Overdue/Paid/Disputed/Cancelled + payment status | ready/sent/processing/paid/overdue/credited | Different model; R1 "credited" vs XDrive credit-note documents | **REQUIRES ADAPTATION** |
| X-16 | Partial-delivery invoicing | `ops-store.ts:457` | not found | — | Blocked as "needs confirmed rule" | Correctly refuses to invent | **COMPATIBLE** (truth) / rule **UNCONFIRMED** |
| X-17 | Invoice references | `assumptions.ts` referenceFormats `INV-####`; client max+1 | BR-30, BR-31 | `INV-YYYYMM-NNN` server-allocated; `XD-NNNNNN` IDs | Client-side, different format | Already flagged D6; format wrong | **REQUIRES ADAPTATION** |
| X-18 | CSV export guard | `src/lib/export-core.ts` `sanitizeText` | BR-36 | Prefix `'` only if formula-like **and not numeric**; quote every cell | Prefix `'` for any text starting with `= + - @ \t \r` (incl. "-12.50" as text); numbers kept numeric; quote only when needed | R1 also guards tab/CR (stronger); R1 prefixes numeric-looking **strings** (XDrive does not). Both RFC-4180 valid | **COMPATIBLE**, minor difference (C-06) |
| X-19 | Issuer fiscal identity | `src/lib/tenant-config.ts` | `app/config/company.ts`; invoice `issuer_vat_number_snapshot` | XDrive VAT `GB 375949535`, company 13171804, address on record; per-invoice snapshot from `companies.vat_number` | Tenant config; VAT null | R1 design (tenant config, snapshot at document time) matches XDrive's snapshot model. R1 must **not** hardcode the VAT number; read from issuer company | **COMPATIBLE** (design); value now **known** |
| X-20 | Compliance rules | `src/domain/compliance-rules.ts` | BR-32..35 | DB-driven `compliance_document_requirements` per account type; conditional flags; CPC by vehicle function; enforced at publish/execution | Hardcoded 11 rules, all unconfirmed, "blocking" not enforced; MOT/V5C/tacho rules not in XDrive list; GIT/PL marked blocking where XDrive marks conditional | Divergent; R1 overstates GIT/PL/EL/O-licence as blocking | **INCOMPATIBLE** (D-03) |
| X-21 | Expiry warning window | `src/lib/demo/generate.ts` (2–29 days) | BR-32 | 30 days | Demo data only, no rule | No rule to compare; adopt 30 days | **REQUIRES ADAPTATION** |
| X-22 | Roles/permissions | `src/domain/roles.ts` | §3 | 13 roles, 31 capabilities, membership subroles, fail-closed routes, server enforcement | 8 roles, 19 permissions, client switch | E.g. XDrive dispatcher **can** post loads and award quotes; R1 dispatcher cannot. XDrive fleet_manager cannot award; R1 cannot either (aligned). R1 owner_driver has `quote.award`/`load.post`; XDrive owner driver posts only via `/driver/post-load` | **INCOMPATIBLE** (D-04) |
| X-23 | Audit identity | `types.ts` `AuditEntry` | `owner_audit_log`, extension audit fields | Stable `actor_user_id` NOT NULL, no FK for survival | Stable `actorId`, `authorisedBy` source | Principle aligned | **COMPATIBLE** |
| X-24 | Adapter contracts | `src/domain/ports.ts` | Supabase RPCs, API routes | Server-authoritative RPC + RLS | Ports with `PortResult` codes | Useful seam but shaped on R1 types, not on XDrive tables | **REQUIRES ADAPTATION** |
| X-25 | Vehicle taxonomy | `types.ts` `VehicleType` (7) | BR-37 | 24 slugs | 7 labels | Incompatible enum | **REQUIRES ADAPTATION** |
| X-26 | Payload/weight limits | `assumptions.ts` maxGrossWeightKg, payloadKg | not found in files read | — | Unconfirmed numbers | No authority located | **NOT VERIFIED** |
| X-27 | Visual identity | `src/index.css`, `__root.tsx` fonts | §6 | Inter, 18 tokens, pill actions, gold commercial CTA | Instrument Sans + JetBrains Mono; navy `#0B2F6B` + orange `#F79502` (sampled from logo, not official); shadcn radius 10px | Independent visual identity — explicitly prohibited by XDH-019 §06 | **INCOMPATIBLE** (D-05) |
| X-28 | Light-only | `__root.tsx` | XD-001 | Light only | Light only | Aligned | **COMPATIBLE** |
| X-29 | Multi-stop POD/final POD | `capturePod` per stop | `driverStopExecution.ts` `canonicalFinalPod` | Final stop may reference canonical final POD | Each stop needs its own POD | Stricter but not equivalent; would double-capture | **REQUIRES ADAPTATION** |
| X-30 | Payments | Coverage page (readiness only) | BR-08 | Stripe Connect direct charge, webhooks | None | Correctly not simulated | **EXTERNAL DEPENDENCY** |
| X-31 | Pay by Bank | — | **no occurrence** in repo (code search for "pay by bank", `pay_by_bank`, `open_banking`: 0 results) | — | — | No authority exists | **NOT VERIFIED / MISSING AUTHORITY** |
| X-32 | GPS / tracking | `ops-map.tsx`, demo positions | telematics migrations, `lib/tracking/` | Real telematics + driver locations | Demo positions | Not compared in depth | **NOT VERIFIED** |
| X-33 | Messenger/notifications/load alerts | demo conversations/alerts | `071_notification_architecture`, load-alert migrations | Real | Demo | Not compared in depth | **NOT VERIFIED** |
| X-34 | Onboarding | — | onboarding state machine migrations | Exists | Not built | — | **MISSING** (not in R1 scope) |
| X-35 | Statements, purchase invoices | Finance aging | `/admin/finance/statements`, AR/AP tests | Exists | Aging + register only | — | **MISSING** |
| X-36 | Membership billing | Company `plan` string | BR-09 | Stripe Billing plans | Label only | — | **REDUNDANT** (label) |
| X-37 | Exports (PDF/XLSX/CSV builders) | `src/lib/export-*.ts` | `lib/invoicePdf.ts`, `lib/spreadsheetExport.ts`, `lib/server/invoicePdf.ts` | Server PDF with fiscal totals contract | Client jsPDF/write-excel-file | XDrive already has server builders; R1 builders are duplicate capability | **REDUNDANT** (pending comparison of fiscal totals contract, [NV]) |
| X-38 | Demo/recorded separation, truth labels | `RecordSource`, lifecycle evidence | constitution "no simulated production data" | — | Strong separation | Principle aligned; not applicable to production | **COMPATIBLE** (lab only) |

## 8. Resolved and unresolved assumptions

| R1 item | Previous status | New status | Authority |
|---|---|---|---|
| **D7** VAT fixed 20% / tax codes | CLOSED (values unconfirmed) | **RESOLVED BY AUTHORITY — R1 IMPLEMENTATION NON-CONFORMANT** | BR-04..07. R1 must adopt the 5 treatments (X-02) |
| **D13** Compliance rules | PARTIAL (needs input) | **RESOLVED BY AUTHORITY — R1 IMPLEMENTATION NON-CONFORMANT** | BR-32..35. R1 list diverges (X-20). Remaining unknown: body of `company_compliance_issues` and `vehicle_requires_driver_cpc` (not read) |
| **D18** Gate definitions | CLOSED (needs confirmation) | **RESOLVED**: official gates are **G01–G09** (G09 Performance exists; R1 omitted it). Statuses must be **PASS / FAIL / NOT VALIDATED / NOT APPLICABLE**; R1 uses PASS/FAIL/NOT TESTED/BLOCKED | `GLOBAL_QUALITY_GATES.md`. R1 vocabulary **non-conformant** (C-03) |
| **D22** Assumptions register | CLOSED (values unconfirmed) | **PARTIALLY RESOLVED** | See rows below |
| `payment_terms_days` 30 | UNCONFIRMED | **RESOLVED**: Pay now/7/14/30, default 14, +15 once | BR-01..03 |
| `default_tax_code` | UNCONFIRMED | **RESOLVED**: derived from issuer VAT registration; `standard` fallback for registered supplier without settings | BR-06 |
| `tax_codes` | UNCONFIRMED | **RESOLVED** | BR-04 |
| `broker_pricing` "manual" | UNCONFIRMED | **RESOLVED (principle)**: no platform margin; broker's own | BR-08, BR-10 |
| `pod_requires_signature` | UNCONFIRMED | **RESOLVED**: drawn signature required; typed name never counts | BR-17, BR-18 |
| `pod_max_photos` 6 | UNCONFIRMED | **RESOLVED**: min 1, max **10** delivery photos | BR-17, `podCompletion.ts` |
| `pod_photo_max_bytes` | UNCONFIRMED | **UNCONFIRMED**: bucket policy not read | storage migrations [NV] |
| `quote_range_pence` | UNCONFIRMED | **UNCONFIRMED**: no bound found | — |
| `reference_formats` | UNCONFIRMED | **RESOLVED**: `INV-YYYYMM-NNN`; `XD-NNNNNN`; job ref prefix `DC` in `company.ts` (usage not verified) | BR-30, BR-31 |
| `document_validity_days` null | UNCONFIRMED | **RESOLVED (consistent)**: expiry from document; warning window 30 days | BR-32 |
| `slot_minutes` 15 | UNCONFIRMED | **UNCONFIRMED** | `DELAY_OPTIONS` 15/30/45/60 exist in `company.ts` but are delay options, not a slot rule |
| `daily_driving_limit_hours` 9 | UNCONFIRMED | **UNCONFIRMED** | not found |
| `max_gross_weight_kg`, `payload_kg` | UNCONFIRMED | **UNCONFIRMED** | not found; CPC function uses `max_weight_kg` |
| Fiscal identity / VAT number | "none supplied" | **RESOLVED**: XDrive Logistics Ltd, company 13171804, VAT **GB 375949535**, 101 Cornelian Street, Blackburn BB1 9QL | `app/config/company.ts`. Must be read from the issuer company record at invoice time, never platform-wide (consistent with XDH-018) |
| Partial-delivery invoicing | refused | **UNCONFIRMED** | no rule found |

### Source conflicts (reported, not resolved)

| ID | Conflict | Sources | Precise missing authority |
|---|---|---|---|
| C-01 | Stop statuses: DB check allows `pending/arrived/completed/skipped`; TS uses `en_route` and `cancelled`; `webStopFinalization.ts` treats `skipped` as terminal while `driverStopExecution.ts` says it is **not** terminal | `20260829192913…sql`, `driverStopExecution.ts`, `webStopFinalization.ts` | Later migration altering `job_stops_status_check` not located; owner/engineering decision on `skipped` |
| C-02 | Trading terms say collection photo ≥1 may be required before Loaded; DB says photos optional, handover mandatory | `roleTradingTerms.ts` vs `20261031142301…sql` | Which is current policy ("may require" wording permits both) |
| C-03 | Gate vocabulary: R1 PASS/FAIL/NOT TESTED/BLOCKED vs official PASS/FAIL/NOT VALIDATED/NOT APPLICABLE; G09 missing in R1 | `GLOBAL_QUALITY_GATES.md` | None: authority is clear; R1 must adapt |
| C-04 | Typography metadata/bottomNavigation 12/16 vs protected operational minimum 14/18 | `xdrive-typography-v1.json` vs `AGENTS.md` | Design authority ruling (owner register lists a related open conflict) |
| C-05 | `xdrive-typography-v1.css` requested by XDH-019 does not exist in repo | code search | Confirm whether the file is expected |
| C-06 | `company.ts` comment says "Standard XDrive terms are 14 or 30 days" while the 2026-11-14 migration adds 7 days | `company.ts` vs migration | None: later migration (applied to production per its header) is authoritative |
| C-07 | Colour `.md` (green Quote Now, navy View Map) vs JSON/design doc (gold, royal blue) | `docs/design-system/*` | Owner register XD-002 already rules: JSON wins |
| C-08 | Pre-2026-10-04 hard double-booking guard vs current advisory-only rule; test `fleetDoubleBookingDbGuard.test.ts` still exists | migrations, `__tests__` | Test content not read [NV] |

## 9. Defect and incompatibility register (R1 vs authority)

| ID | Defect | R1 file | Corrective action | Regression tests required |
|---|---|---|---|---|
| D-01 | `skipped` and `failed` stop outcomes do not match XDrive; free-text reason weaker than structured cancellation/exception | `src/domain/lifecycle.ts`, `ops-store.ts` | Adopt XDrive stop statuses and `DELIVERY_OUTCOMES`/`parseStopCancellation` semantics; remove R1 `failed` | Port `webStopFinalization.test.ts`, `reserveMultiStopPod.test.ts` scenarios |
| D-02 | POD accepted with zero photos; max 6; missing Left At / item count / Delivered On / review states | `ops-store.ts` capturePod, `assumptions.ts` | Mirror `hasCompletePodEvidence` + `parseStopCompletion` | Port `podEvidenceInterpretationParity.test.ts` cases |
| D-03 | Compliance rules overstate blocking (GIT, PL, EL, operator licence) and add MOT/V5C/tacho not in XDrive requirements | `src/domain/compliance-rules.ts` | Replace with read-only projection of `compliance_document_requirements` | Port `identityComplianceFoundation.test.ts` cases |
| D-04 | Role/permission matrix diverges (dispatcher cannot post/award; no membership subroles; no finance/compliance/viewer) | `src/domain/roles.ts` | Map to `WorkspaceRole`/`WorkspaceCapability`; never authorise client-side | Port `roleCapabilities.test.ts`, `workspaceRouteMatrix.test.ts` |
| D-05 | Independent visual identity (Instrument Sans, orange `#F79502`, non-pill buttons) | `src/index.css`, `src/routes/__root.tsx` | Adopt Inter + 18 tokens + 5 action variants + pill geometry | Visual contract tests equivalent to `workspaceTypographyGuard.test.ts` |
| D-06 | Payment terms single 30-day number | `assumptions.ts`, `ops-store.ts:477`, `generate.ts:561` | Use BR-01..03 | Port `xdrivePaymentTermsContract.test.ts` |
| D-07 | VAT model incomplete | `assumptions.ts` | Use BR-04..07 with integer-pence arithmetic; verify identical rounding | Port `financeVatSnapshotIntegrity.test.ts` |
| D-08 | Award skips carrier acceptance, payment acknowledgement, buyer exposure limits | `ops-store.ts` acceptQuote | Model booking offer + acceptance | Port `bookingOfferCarrierAcceptance.test.ts`, `transportBuyerRiskControls.test.ts` |
| D-09 | No collection handover gate before Loaded | `lifecycle.ts` | Add handover requirement | Port `driverCollectionHandoverContract.test.ts` |
| D-10 | Gate vocabulary and missing G09 | `coverage-data.ts`, `docs/validation.md` | Adopt official vocabulary; add G09 as NOT VALIDATED | Unit test on gate enum |
| D-11 | Job status names incompatible | `types.ts`, `lifecycle.ts` | Adopt XDrive raw statuses + `classifyWorkspaceJobStage` | Port `workspaceJobStage.test.ts`, `jobLifecycleStatusGuard.test.ts` |

None of D-01…D-11 was fixed in this pass (XDH-019 §11: do not modify R1).

## 10. Reusable and superior implementation register

| ID | R1 asset | Claim | Evidence | Status |
|---|---|---|---|---|
| R-01 | `src/domain/diary.ts` sweep-line overlap (`overlappingPairs`) | Finds nested, simultaneous and long-over-short overlaps in O(n log n + k); XDrive's disabled guard found only the first conflict | `diary.test.ts` brute-force comparison [RUN] | **SUPERIOR — EVIDENCE REQUIRED**: must be re-tested on XDrive job windows (X-10) and kept advisory (BR-24) |
| R-02 | Integer-pence VAT (`vatFor`) | Avoids float/numeric drift | unit tests [RUN] | **SUPERIOR — EVIDENCE REQUIRED**: must reproduce XDrive `round(net*rate/100,2)` exactly, incl. reverse charge |
| R-03 | Demo-vs-recorded evidence labelling (`RecordSource`) | Prevents simulated data appearing real | tests [RUN] | Useful for XDrive demo route `try-xdrive-demo`; [NV] there |
| R-04 | CSV tab/CR formula guard | Covers two prefixes XDrive's guard does not | `export-samples.test.ts` [RUN] | **SUPERIOR — EVIDENCE REQUIRED**: XDrive guard must also keep numeric strings unprefixed |
| R-05 | Axe accessibility harness (`src/test/screen-helpers.tsx`) | Automated a11y checks with negative control | [RUN] | Portable pattern to XDrive Vitest |
| R-06 | Issuer-as-dependency PDF footer | Matches XDrive snapshot model | test [RUN] | **COMPATIBLE** |

Nothing in R1 is declared superior without the XDrive-side evidence listed.

## 11. Prioritised remediation programme (R2 proposal, not started)

| Priority | Work | Depends on |
|---|---|---|
| P0 | Freeze R1 business logic as **non-authoritative**; mark D-01…D-11 on Coverage page | — |
| P0 | Replace `assumptions.ts` resolved values with XDrive-sourced constants **with file citations** (terms, VAT, POD limits, references) | owner approval to modify R1 |
| P1 | Adopt XDrive status vocabulary (jobs, stops, quotes, invoices) via a mapping module mirroring `workspaceJobStage.ts` | C-01 answer |
| P1 | Adopt XDrive POD and stop-completion validation (D-01, D-02, D-09) | C-01, C-02 answers |
| P1 | Adopt official design tokens (D-05) | C-04 answer |
| P2 | Role/capability projection (D-04); award/offer/acceptance (D-08) | sanitised RLS/role contract |
| P2 | Gate vocabulary + G09 (D-10) | — |
| P3 | Candidate upstream contributions R-01, R-02, R-04 as proposals to XDrive's own repo, by XDrive's agents, under XDrive gates | owner authorisation; not by Hercules |

## 12. Integration prerequisites

1. Owner authorisation for any change to Hercules R1 (this audit made none) and, separately, for any XDrive change (none authorised).
2. Answers to C-01, C-02, C-04, C-05.
3. Sanitised schema dump and RLS policy text (migrations are not a substitute for the live schema).
4. Bodies of `company_compliance_issues`, `vehicle_requires_driver_cpc`, `driver_update_job_status_atomic`.
5. XDrive local PowerShell gates (`verify-protected-workspace-invariants.ps1`, `verify-global-governance.ps1`) must run on any port; they cannot run in the Hercules sandbox.
6. Any reuse goes into XDrive via XDrive's own process (MAIN-only policy, no GitHub Actions, guardian review). Hercules has **no** write path.

## 13. G01–G09 validation requirements

Official vocabulary applied (`GLOBAL_QUALITY_GATES.md`).

| Gate | Requirement (official) | This audit | R1 lab status |
|---|---|---|---|
| G01 Functional | Route/action inventory with actual results | Source inventory only | NOT VALIDATED (no XDrive data) |
| G02 Visual | Rendered screenshots, typography, colour | Design system read; R1 non-conformant (D-05) | **FAIL** vs official design authority |
| G03 UX | Navigation, states, keyboard/touch, back | Not tested against XDrive | NOT VALIDATED |
| G04 Data | Real contract validation, IDs, transitions, duplicates | Contracts extracted; R1 diverges (D-01, D-02, D-06, D-07, D-11) | **FAIL** vs XDrive contracts |
| G05 Security | Server authorisation, cross-tenant negatives, RLS | R1 has no server authorisation | **FAIL** (by design, lab) |
| G06 E2E | Authorised realistic flows on devices | None | NOT VALIDATED |
| G07 Regression | Existing + new tests, invariants, build, diff | R1 133/133 [RUN]; XDrive ~600 test files not executed | R1: PASS (lab only); XDrive: NOT VALIDATED |
| G08 Evidence | Base SHA, diff, commands, captures, blockers | This report; base SHA pinned; diff = 0 to XDrive | PASS for this audit artefact only |
| G09 Performance | Cold/warm timings, five runs, p75 | None | NOT VALIDATED |

**RELEASE READY: NO.**

## 14. Evidence and checkpoint register

### 14.1 XDrive files inspected (source only, commit `2c9b7a14`)

Governance: `AGENTS.md`, `docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md`, `OWNER_DECISIONS_REGISTER.md`, `GLOBAL_QUALITY_GATES.md`, `RELEASE_POLICY.md`, `AGENT_ENTRY_CHECKLIST.md`.
Config/infra: `netlify.toml`, `scripts/netlify-ignore-foreign-site.mjs`, `app/config/company.ts`.
Design: `docs/design-system/XDRIVE_OFFICIAL_COLOUR_SYSTEM_V1.md`, `docs/design-system/XDRIVE_OFFICIAL_DESIGN_SYSTEM_V1.md`, `public/brand/xdrive-colour-system-v1.json`, `public/brand/xdrive-typography-v1.json`.
Domain: `lib/invoiceVat.ts`, `lib/invoicePaymentTerms.ts`, `lib/invoiceStatus.ts`, `lib/brokerFinance.ts`, `lib/commercialBilling.ts`, `lib/roleCapabilities.ts` (partly truncated), `lib/workspaceRole.ts` (partly truncated, capability sets read via search), `lib/companyDocumentAssessment.ts`, `lib/vehicleSizeRange.ts`, `lib/legal/roleTradingTerms.ts`, `lib/jobs/jobLifecycleStatus.ts`, `lib/jobs/workspaceJobStage.ts`, `lib/jobs/driverStopExecution.ts`, `lib/jobs/webStopFinalization.ts`, `lib/jobs/podCompletion.ts`, `lib/diary/canonicalDiary.ts`, `lib/quotes/canonicalQuote.ts`, `lib/pod/canonicalPodEvidence.ts`, `lib/finance/safeFinanceCsv.ts`.
Migrations: `20260820105000`, `20261114092953`, `20260820105500`, `20261004184600`, `20260820104000`, `20261031142301`, `20261006160226`, `20260829192913`, `20260917221950`, `20260929094000`, `20260909104357`, `20260729162000`, `20260926181245`, `20260920193000`, `20260909110900`, `20260927150500` (16 of ~465).
Tests: `__tests__/stripeConnectDirectChargeContract.test.ts` (1 of ~600 read; the rest listed by name only).
Docs: `docs/canonical/CX_MULTI_DROP_CONTRACT_AUDIT_2026-08-29.md` (historical: predates `job_stops`).
Searches: `xdrive-colour-system-v1*` (json, css found), `xdrive-typography-v1*` (json only), Pay by Bank terms (0 results), `margin` in `lib/` (9 files).

### 14.2 Hercules R1 files inspected

`src/domain/assumptions.ts`, `lifecycle.ts`, `diary.ts`, `pricing.ts`, `compliance-rules.ts`, `roles.ts`, `types.ts`, `ops-store.ts` (excerpts), `src/lib/export-core.ts`, `docs/registers.md`.

### 14.3 Runtime evidence

| Command | Result |
|---|---|
| Hercules `run_tests` (all) | 10 files, **133/133 passed**, 2026-12-06 17:07 |
| XDrive anything | **not executed** |

### 14.4 Checkpoints

- XDrive: no change (read-only). Base SHA `2c9b7a14f8b96a59627a7e6945e265951dc8aa48`.
- Hercules R1: no source or behaviour changed; only this document was added under `docs/audit/`. Previous checkpoint `/tmp/r1-checkpoints/xdh018-final.tgz` remains valid.

### 14.5 Known gaps in this audit (honest scope)

- Not every XDrive route/page/tab/subtab was inspected; no XDrive page was rendered.
- Rules for direct bookings, private groups, load alerts, GPS, messenger and notifications were located but not extracted.
- Super Admin: gate and nav only.
- Flutter repository: not accessible from this authorisation.
- RLS policy text, Edge Functions and live schema: not inspected.

---

## 15. R2 update (XDH-020)

| Item | R1 | R2 |
|---|---|---|
| Tests | 133 passed | 157 passed, 0 skipped, 13 files [RUN 2026-12-06 18:10] |
| Lint, typecheck, build | passed | passed [RUN] |
| Checkpoint | `/tmp/r1-checkpoints/r1-pre-r2.tgz` | `/tmp/r1-checkpoints/r2-validated.tgz` (r2-final kept) |
| Award flow | job created at award (D-01) | booking offer, carrier accepts or declines with reason [SRC][RUN] |
| Evidence | POD signature only | collection ≥1 photo; POD 1–10 photos + signature [RUN] |
| Buyer controls | none | 3 commitments / £2,500 until first paid invoice; Super Admin override with audited reason [RUN] |
| Invoicing | pay without approval; 20% only | buyer approval before pay; one +15 day extension; terms 0/7/14/30; five VAT treatments from main [RUN] |
| Visual system | unofficial palette | 18 official colours, Inter, official action pairs, 44 px stadium buttons; raw palette classes removed outside `ui/` (N-02) [RUN screenshots] |
| Validation | — | every workspace, page and main tab inspected on desktop and 375 px; defects N-01 to N-15 recorded, 13 fixed and retested, N-04/N-05 open (P1), N-03 open (P2), N-06 accepted [RUN] |
| Partial delivery | not invoiceable | invoiced at agreed price with buyer approval: **R2 decision, not XDrive authority**, labelled in UI and export [RUN] |

Section 9 defects D-01 to D-11 are reconciled in `r2-registers.md`. Section 8 conflicts C-01 to C-08 are resolved there; four of them are **R2 decisions pending owner sign-off (G09)**. Sections 12–13 (integration prerequisites, G01–G09) are unchanged: no gate is validated, because no production system was connected, by instruction.

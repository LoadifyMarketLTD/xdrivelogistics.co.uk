# Super Admin construction checkpoint - 2026-12-01

Status: incremental construction; NOT RELEASE READY for the full mandate.

## Reconciled baseline
- Local main, origin/main and published Netlify Production: 1cd0190d93c3036d28d92579653363b80fb2491a.
- Production deployment: 6b0ee9e868e229976418e428.
- Corrected inventory: 76 exact page.tsx routes, originally 43 API route.ts files. The initial 79 count included SuperAdminUserListPage, SuperAdminLiveTablePage and notificationsPage components; these are not routes. The new summary endpoint raises the API inventory to 44.
- Existing local changes backed up before mutation under E:/XDRIVE-LOGISTICS/CHECKPOINTS/SA-V1-20261201-preconstruction (patch plus seven files).
- Unrelated OPPO_QA_EVIDENCE, SEARCH_LOADS_EVIDENCE and RECOVERY-HEAD.txt excluded from release.

## Implemented in this increment
- SA-P01 partial: shared navy/white headers, readable primitive typography, flatter surfaces, semantic badges, responsive filter controls.
- SA-01: retained and reviewed local separation of Recovery from Document Review; recovery navigation retained.
- SA-02 partial: four-column Document Review, visible family controls, expandable metadata and review actions, page-only summary hidden, bounded source reads with exact-count/incomplete-page checks. Single-family pages read direct offsets.
- SA-03 partial: Drivers reads the administrative driver identity endpoint; account status and app access are distinct. Availability/GPS remains in its separate page.
- SA-04 partial: vehicle tracking no longer asserts mechanical or compliance Health/READY.
- SA-05 partial: Fleet Compliance explicitly excludes company documents and separates driver/vehicle evidence.
- Status mapping now covers approved, expired, under_review, unverified and explicit app-access labels.

## Evidence and checks
- Super Admin regression: 222/222 tests in 35 files passed (super-admin-regression.log).
- New pagination runtime tests: 4/4 passed, including >1000 records, final partial page, truncated-source rejection and source failure.
- Controlled actual-primitives rendering at 1440 and 390 px: passed; screenshots foundation-1440.png and foundation-390.png. A red View-button CSS collision was found visually, fixed, and retested.
- Controlled fixture is NOT authentication/E2E or live Production validation.
- TypeScript final standalone check passed; relevant ESLint passed; protected invariant gate passed.
- Initial full build passed. Final frozen-source build passed (final-build-recovered.log, exit 0). The strict PowerShell wrapper interrupted an earlier attempt on an expected native stderr warning; corrected cmd-level redirection preserved stderr and verified the real exit code.
- Secret-pattern scan of release files: zero matches; this is not a claim of an exhaustive security audit.
- Production browser was accessed through Windows UI Automation without transferring tokens. production-before.png confirms Recovery was still embedded before publication.
- before-drivers/vehicles/fleet-compliance/insurance captures were taken during navigation and MUST NOT be treated as settled-page validation.

## Historical failures reconfirmed (not suppressed)
19 failures in fraudReviewCaseFreshDbFix, identityComplianceFoundation and fraudReviewCaseRouteAuditGate:
- 16 mocked fraud PATCH tests provide owner role without required active status and fail at the unchanged owner verifier (403).
- 1 source-contract test expects an inline role check removed by the shared owner-verifier architecture.
- 2 tests require the deliberately removed GitHub Actions workflow.
No Actions restored, security checks weakened, or expectations changed to manufacture PASS. The fraud route and owner verifier are unchanged by this increment.

## Remaining acceptance work
- Controlled commit/push, Netlify published-commit confirmation and settled authenticated Production validation.
- Document search, cross-family paging beyond the existing 5000 merged-window safety limit, canonical document labels, complete inspector and request-update UX, and review-action mocked browser E2E remain open.
- Fleet Compliance still reports persisted driver/vehicle evidence; canonical identity evidence, applicability and full eligibility aggregation remain open.
- Drivers still needs driver-type, assignment and canonical compliance/readiness summaries (the existing inspector retains available detail).
- Vehicle registry still needs the full requested administrative/compliance inspector reconciliation and compact register layout.
- Insurance classification correction, account/test classification, and all remaining SA-P02 through SA-P10 requirements remain open.
- V1.1 READ_FIRST.md explicitly identifies SA-P11 as final audit and integrated validation under V1.0 chapters 13-18. It remains open.
- G01-G08 are not globally passed. No approvals, rejections, reminders, suspensions, financial operations or Production DB writes were executed for tests.
Unauthenticated Production GET checks: documents, driver registry, fleet compliance and vehicle governance each returned HTTP 403.

## Increment 1 publication and authenticated validation
- Published source commit a8d0244b25b25f009cab258b30e9523ccf33fa3b.
- Netlify Production 6b0f0c9298d37d634139b413 published 2026-12-01 18:10:13 UTC.
- Settled screenshot: production-document-review-a8d0244b.png, inspected directly.
- All five live family filters verified against owner-category cells: Drivers 5, Vehicles 7, Companies 3, Identity 25 on its first page; All 25 on its first page.
- Live total 53 documents. Forward/back pagination verified through pages 1, 2 and 3 and restored to page one.
- Rejection modal opened; confirmation was disabled without a reason; Cancel closed it. No review decision was submitted.
- Owner View action produced the secure-preview link. The signed URL was not exported. This is an authorised audited read, not a document approval or replacement.
- Early UI automation assertions were corrected to the observed UIA patterns (Toggle for family buttons; split Page/number text nodes for the pager). Those failed harness attempts are not counted as product PASS.

## Increment 2 implementation and validation
- Replaced the all-family growing-prefix read with bounded ordered-stream merging. The arbitrary 5000 merged-record cutoff is removed; only the selected page is hydrated with owner/company context.
- Tested offset 5800 in a deterministic 10037-document fixture, exact counts, final pages, beyond-total pages, server truncation and source errors. No test data was written to Production.
- Insurance source filter now includes goods_in_transit and public_liability driver/vehicle evidence alongside insurance categories. MOT and historical goods_vehicle_test are not included as insurance.
- Added shared commercial document labels across Document Review, Insurance, Operator Licences, Expiry Tracking and Fleet Compliance.
- Generic legacy driver insurance remains category-not-specified; historical goods-vehicle tests remain explicitly historical. No document type was changed in storage.
- Expired evidence is now displayed as expired in Insurance, Operator Licences and Expiry Tracking, separately from historic approval.
- Vehicle display identity falls back through non-empty registration, reg_plate and reg fields within each record. No records are deduplicated or merged.
- Removed duplicate GPS badges from tracking cells. Unknown tail-lift data no longer displays as a confirmed absence. Administrative vehicle status and operational availability are separate.
- Phase 2 regression: 235/235 tests in 38 files passed; relevant lint, TypeScript and protected invariants passed; production build exit 0 (phase2-build.log).
- Increment 2 commit, deployment and live validation are pending at the time this checkpoint is committed.

Remaining: document search, full canonical identity/applicability/eligibility aggregation, full Drivers/Vehicle inspectors and summary coverage, test-account evidence classification, recovery diagnostic layout, remaining departmental construction and comprehensive G01-G08 acceptance. Increment 1 open items superseded explicitly above are closed only to the extent of the stated evidence. Full mandate remains NOT RELEASE READY.
## Increment 2 publication and live findings
- Commit 7ba9f3ce2514104bec21be4df2bc85433b7bb008 published in Netlify Production 6b0f0fcf4a19e6d109b64030 at 18:24:14 UTC.
- Settled live pages inspected: Vehicle Registry, Fleet Compliance, Insurance, Onboarding Recovery and Document Review. Screenshots production-7ba9f3ce-*.png are outside Git.
- Vehicle Health column absent; GPS and administrative resource status are distinct; duplicate KN71FDY records remain separate by ID/company.
- Insurance live snapshot contains six records: Motor Insurance, Public Liability and an unspecified legacy driver category. No goods_in_transit-classified record is present in that snapshot. A live assertion assuming one existed was rejected as an invalid data assumption; GIT inclusion is proven by controlled classification tests, not invented live rows.
- Drivers live validation FAILED: PostgREST cannot find drivers -> company_id relation. The previously existing administrative endpoint was activated by the new page and its implicit join failed against Production. This remained a real production defect until the next code release; do not classify SA-03 closed before live retest.
- The targeted fix removes that relation select and reuses explicit company-ID lookup. The driver test mock now rejects that nonexistent join and no longer supplies embedded company data; company-name resolution is asserted.

## Supplied visual reference V1.1
- Received original Approved_Visual_Master.png, 151-page Visual Master Book, 12-screen preview, offline catalog, route coverage, design system and screen specification.
- Original image inspected directly; PDF sections VM-025, VM-039 and VM-040 consulted, together with full route-coverage/design-system/read-first/start notes.
- 76 primary route designs and 145 total design references are proposed/source-mapped designs, not deployed pages or live evidence. No sample metrics, names, vehicles, maps or actions were copied to Production.
- Cloud browser rejected local HTML file execution by protocol policy. No workaround was attempted; static image/PDF/specification content was used. No interactive HTML-catalog validation is claimed.

## Increment 3 implementation and checks
- Dedicated owner-only exact global compliance count endpoint, using metadata HEAD counts across four families, without loading files or relying on a 500-record sample.
- Count API runtime fixture: 2007 records; verifies global totals, inclusive expiry-today boundary, unavailable counts -> 503 without zeros, unauthorized -> 403 before reads, and no-store response.
- Overview labels approval and expiry separately and exposes exact scope. One existing source-contract expectation was updated because the actual API contract changed from bounded snapshot to exact counts; new runtime tests verify the replacement behavior.
- Recovery historical percentage is collapsed in Progress history; canonical progress remains primary. No dossier state or notification was changed for this layout correction.
- Original master alignment: evenly distributed family controls, rounded rectangular semantic badges with capitalized display labels, uniform View controls. Actual shared primitives rendered and inspected at 1440/390 px in a controlled fixture; those are not complete live mobile E2E evidence.
- Drivers production-schema fix included as described above; no migration, relation creation or permission relaxation.
- Final regression: 238/238 tests in 39 files passed. Relevant lint, standalone TypeScript and protected invariants passed. Final production build exit 0 (phase3-final-build.log).
- An earlier local build was intentionally stopped only within this agent's own process tree after discovering the live driver failure, then rebuilt with the correction. Flutter/Android/Gradle processes were untouched.
- Publication and authenticated retest of increment 3 are pending at commit time.
- Additional department reads found an All Companies governance timeout. Command Centre title detection did not confirm its exact heading; that read is not a PASS. Marketplace data rendered. Other department results remain in department-read-validation.log and require full acceptance.

Full construction and SA-P11 remain open. This checkpoint does not certify RELEASE READY or global G01-G08 PASS.
## Increment 3 publication and live findings
- Commit 1441e61251b2a352eaab4f568a4238a81a33e6b4 published in Netlify Production 6b0f1512df18f5e040896ba7 at 18:46:46 UTC.
- Driver register now loads in authenticated Production, including separate Account and App access columns. Evidence: production-1441e612-drivers.png. The missing relation defect is corrected; remaining driver coverage above remains open.
- Exact sidebar navigation to Compliance Overview exposed HTTP 503 on its new summary API. The shared approved/pending literals were invalid for the driver/vehicle doc_status enum. Empty HEAD error text also hid the explanation. This was a real failed live acceptance, despite the prior controlled fixture passing.
- All Companies initially returned a 22.37-second HTTP 200 after the UI timeout; a warm repeat loaded in 5.8 seconds. No performance fix or comprehensive company acceptance is claimed.

## Increment 4 correction and checks
- Summary filters now use each source's actual status contract: approved/pending for ordinary documents, verified and unverified/under_review for identity evidence.
- Failed metadata HEAD requests with empty messages now return a nonempty explanation; the Overview also has a nonempty HTTP failure fallback.
- Shared metric cards display unavailable/unknown values neutrally; actual numeric zero retains its configured semantic tone.
- Regression mock rejects invalid doc_status enum literals, covers under_review identity evidence and empty HEAD errors. Exact-count fixture now contains 2008 records, with no Production writes.
- Regression: 240/240 tests across 39 files passed (phase4-regression.log). Relevant lint, standalone TypeScript and protected workspace invariants passed. Production build exit 0 (phase4-build.log). Publication and authenticated live retest remain pending at commit time.
- Full mandate and G01-G08 acceptance remain open; this correction is not a release-readiness certificate.
## Increment 4 publication and authenticated acceptance
- MAIN commit 324d9e9cf9f7d5ffba18370e99ed231699a71c7a published by Netlify Production 6b0f1b0deba0b45ebff3950e at 2026-12-01 19:12:16 UTC.
- Authenticated Overview after Refresh: Total 53; Approved/Verified 53; Pending 0; Rejected 0; Expired 0; Expiring Soon 1 within the configured 30-day window. Document Review pager independently displayed 53 total.
- Netlify summary requests returned HTTP 200 at 19:12:58 and 19:13:03, lasting 2.424 and 2.243 seconds. Anonymous summary API request returned HTTP 403.
- Actual screenshot inspected: production-324d9e9c-compliance-overview.png. The empty count-error defect is corrected to the extent proven by these results and controlled error tests.
- Recovery UIA check: all 10 Progress history controls collapsed. Screenshot production-recovery-progress-history.png inspected. No completion request was sent.

## Increment 5 driver administrative coverage
- Driver registry now reads persisted driver_type and actual vehicles.assigned_driver_id relationships. Names, Account and App access remain distinct; phone moves into driver identity to avoid an extra column.
- Assigned vehicles use the existing per-record registration/reg_plate/reg fallback and entity inspector links. Duplicate plates are never merged. Cross-company assignment relationships are explicitly marked Company mismatch; no stored allocation is changed.
- Assignment reads page in bounded windows with exact-count consistency and incomplete-source checks. A failed source is not displayed as Not assigned.
- Targeted tests: 9/9 passed, including a 1003-vehicle fixture, duplicate registrations in distinct companies, wrong-driver exclusions, missing counts, source errors and count changes. Initial alias-resolution failure was corrected with a relative import; no test expectation was weakened.
- Concurrent PWA commits 159feb82 and e98ae736 were inspected by file scope and fast-forwarded from remote MAIN before typecheck/build. No PWA implementation was authored or reverted by this increment.
- Full regression: 244/244 tests in 40 files passed. Relevant lint, standalone TypeScript, protected invariants and production build passed (phase5-build.log, exit 0). Publication and authenticated visual validation remain pending at commit time.
- Driver compliance/readiness aggregation and the remaining mandate remain open. No operational eligibility is inferred from account status, app access or assignment.
## Increment 5 publication and live acceptance
- Commit 39298d65252995d2c6ce2e6d8c83d2742f55d22a published by Netlify Production 6b0f5027332065f7387b30fa at 2026-12-01 22:58:28 UTC.
- Authenticated Drivers reload displayed both Owner Driver and Company Driver, the Driver type and Assigned vehicle columns, and three assigned vehicle inspector links. Screenshot production-39298d65-drivers.png inspected.
- An assigned vehicle link opened the actual Vehicle identity inspector. A driver View link also opened identity, account/access, readiness and document sections. No mutation was invoked.
- Real screenshot exposed excessive width for long synthetic company names; that layout correction is included in increment 6. Synthetic records have not been deleted, hidden or definitively classified from naming alone.

## Increment 6 shared inspector presentation
- Actual driver inspector showed closed sections stretching into tall empty columns, sub-14px inline typography and a technical implementation note in the main header.
- Reused the canonical shared navy PageHeader and Page container; added Refresh, semantic status presentation and a single record-ID strip. Read-only authority remains visible; API/auth/mutation contracts are unchanged.
- Inspector details use two columns with start alignment, one column below 1100px, stacked label/value fields below 480px and visible keyboard focus. Operational inline typography is at least 14px; section titles are 16-18px.
- Driver identities/company names wrap within bounded cells. Multiple assigned vehicles are disclosed in a native expandable list rather than rendering a potentially oversized row by default; every original ID/link remains accessible.
- Actual inspector TSX/CSS rendered in a controlled fixture at 1440/390px. Assertions cover white title contrast, no page-level horizontal overflow, compact closed sections and native disclosure opening. Evidence phase6-inspector-1440.png and phase6-inspector-390.png. This is not authenticated mobile E2E.
- Temporary visual fixture/config were moved outside the source repository after execution. No sample values were written to Production.
- Final regression passed 244/244 in 40 files; final controlled visual test passed at both widths. Relevant lint, standalone TypeScript, protected invariants and production build passed (phase6-build.log, exit 0). Publication and authenticated live acceptance remain pending at commit time.
- Concurrent remote commit da36ab01 was fast-forwarded without conflicts before this commit. It changes only excluded driver-pwa-reserve source and generated public PWA assets; no Next/Super Admin source, dependency, configuration or security changes. The final build completed after this synchronization.
- Read-only sidebar checks of the first 20 destinations confirmed exact URL paths. Several register datasets rendered; Command Centre remained loading after 17.5 seconds. Route confirmation is not a full function, visual or E2E PASS. Results: phase6-department-route-reads.json; remaining destinations are being checked separately.

## Increment 6 publication and live acceptance
- Commit 1dcb217aef5ff777008d95a0e4d0f6a2148ab70a published by Netlify Production 6b0f544385f15dcae777572d at 2026-12-01 23:16:18 UTC.
- Actual driver inspector screenshot inspected: production-1dcb217a-driver-inspector.png. Navy shared header rendered; technical implementation note absent; closed Account & access summary measured 48px. Fresh UIA snapshots verified Expand and Collapse; Refresh then rendered the same record sections again.
- An immediate cached-state assertion after Expand was too early and was not counted as PASS; fresh snapshots demonstrated the completed native transition.
- Actual Drivers screenshot production-1dcb217a-drivers.png inspected. Company links measured 128-301px and long names wrapped instead of forcing the former oversized company column.
- Read-only sidebar navigation confirmed 62/62 exact destination paths (two phase6-department-route-reads*.json files). One Command Centre read remained loading after 17.5 seconds. These checks do not certify all tabs/actions, visual layouts or complete E2E behavior.

## Increment 7 Document Review filtering and mobile access
- Added server-side document-type search and status/date filters before exact counts and family/merged pagination. Commercial-label aliases include vehicle Motor Insurance and Goods in Transit; generic driver insurance is not relabelled as motor insurance.
- User search is tokenized to letters/numbers before constructing the type predicate; invalid status, overlong and punctuation-only input returns 400. Owner verification remains before source reads.
- UTC expiry window includes documents expiring today without classifying them as expired before their date ends. Historical approval and current expiry remain separate.
- Shared nonempty driver identity and vehicle registration fallbacks now support Document Review; the driver identity helper is also reused by the driver registry. No records or classifications are merged or rewritten.
- Filter scope/search/status remount pagination at page one, preserving the parent filter values. Clear filters is explicit. Redundant onboarding links were removed from the register toolbar; separate pages remain in navigation and Overview.
- Short-lived preview links are bound to both record ID and document family. Approval/rejection RPC authority and audit flows are unchanged.
- Shared LiveTable now ignores cancelled responses and gives a nonempty explanation for empty/unexpected HTTP error messages.
- Added opt-in mobile cards to existing DataGrid/LiveTable primitives for Document Review and Drivers. All fields, semantic headers and action controls remain accessible; other ledgers retain their default table behavior.
- Targeted tests: 18/18 passed. New runtime cases cover a deep filtered page in 1307 licence records, exact totals, label aliases with generic driver-insurance evidence, valid source-specific status values, expiry today, approval versus expiry, unsafe input and owner rejection before reads.
- Actual Document Review TSX/CSS rendered in controlled fixtures at 1440/390px; white title, 14px input, filters, no page overflow and both View/status bounds passed. Native table roles remain explicit in mobile cards. Screenshots phase7-documents-1440.png / phase7-documents-390.png; temporary fixture/config moved outside Git.
- Search currently covers document type/commercial labels. Owner/company/registration search and a fuller secure document inspector remain open.
- Final regression: 254/254 tests in 41 files passed. Relevant lint, standalone TypeScript, protected invariants and production build passed (phase7-build.log, exit 0). Publication and authenticated filter/mobile validation remain pending at commit time. Full mandate is not RELEASE READY.
- Final regression first reported 253 passed / 1 failed: removing the existing Onboarding Approvals link broke its navigation contract. Restored a real workflow link below the register; Recovery remains separate. No test expectation was changed; targeted workflow/filter retest passed 14/14.
- Document details retain the stored review status separately from the visible expiry override. Exact filtered totals can be displayed on single-page Document Review and Drivers results; the applied type-search scope remains visible.
- Command Centre read-only repeat settled after 3.33 seconds with no loading/unavailable message at 23:30:21 UTC. This does not establish a root-cause fix for the earlier 17.5-second loading observation.

- Build recovered from webpack cache-read warnings without deleting caches, resetting source, stopping other agents or weakening checks.
- Actual Command Centre screenshot also reconfirmed an unsafe semantic claim: Fleet readiness 100% is derived from no rejected/expired vehicle evidence, not full applicable requirements. This remains a confirmed open defect for the next increment.

## Increment 8 operational readiness authority
- Confirmed live 100% Fleet readiness and reproduced its cause in runtime tests: an active vehicle with no evidence or merely approved submitted evidence was classified healthy without assessing applicable requirements.
- Before-fix runtime results: 3 failed / 2 passed. After correction, 18 relevant tests passed across readiness authority, cockpit and Command Centre contracts; no existing expectation was weakened.
- Operational cockpit no longer emits an inferred readiness percentage or healthy=true. Legacy health fields are nullable; readiness_assessed and fleetOperationalReadiness capability explicitly remain false until a full authoritative evaluator is integrated.
- Rejected/expired evidence remains visible through the existing adverse-document signal. The operations table labels it Review Documents; absence of flags displays Not Assessed, not Ready or Attention by default.
- Command Centre uses neutral Unknown when the backend has not explicitly assessed readiness. Existing account status, app access, availability, GPS, document evidence, commercial authority and data remain separate and unchanged.
- No database migration, write, eligibility RPC modification, external provider call or change to other workspaces.
- Final regression: 262/262 tests in 43 files passed. Relevant lint, standalone TypeScript, protected invariants and production build passed (phase8-release-build.log, exit 0). Publication and authenticated corrective-release acceptance remain pending at commit time. Canonical full Fleet requirement/eligibility aggregation remains open.
## Increment 7 publication and failed search integration check
- Commit 66e3e656f019c0b86e5c71b3104712fb0eeba336 published by Netlify Production 6b0f5b534e1c57095b375be9 at 2026-12-01 23:46:49 UTC.
- Actual Motor Insurance search displayed an applied search but still returned the unfiltered 53 total. Live search acceptance FAILED. API filter tests were correct; shared LiveTable always deleted endpoint search when its unused internal search state was empty.
- Added a shared URL builder with explicit ownership: page/custom-toolbar search is preserved; only an actually enabled built-in search can replace or clear its search parameter. New runtime request tests cover preservation, overriding/clearing, pagination and ampersand encoding.
- Search/Document API/readiness targeted retest: 17/17 passed. The earlier increment 8 local pipeline (259 regressions, lint, TypeScript and invariants passed) was intentionally stopped only within its verified own process tree after this live bug was found, before accepting a build. Final gates rerun with the URL correction; Flutter and other agent processes were untouched.
- Production search remains unvalidated until the corrective release is published and retested.

- The first complete search-fix regression exposed the existing pagination source contract. Pagination setters remain in LiveTable rather than moving them into the new search-ownership helper; original tests were kept unchanged. Targeted pagination/search/document/readiness retest passed.
- Authenticated status filtering verified Pending review with exactly 0 total; the initial multi-key attempt had selected Approved / Verified because changing the filter remounts the form. Selecting the observed native dropdown option correctly verified Pending review. No document decision was submitted.

- Authenticated compact-window check measured a real document viewport of 600px, native browser minimum outer width 676px, no document-level horizontal scrolling and visible View/status controls. Original Maximized window restored. Controlled 390px render remains separate from physical-phone E2E.
- Netlify metadata localized the earlier delay: operations-cockpit 24.887s, command-centre 5.148s and stats 2.705s at 23:08:08 UTC. The overview awaits all three; SQL-level cause and progressive loading remain open, not attributed to laptop memory.
- No direct commercial data or permission writes were performed. Normal audit logging for authorised secure View reads is preserved.

## Increment 9 — Fleet compliance resource registry (2026-12-02)

Prior increment live validation: MAIN 57f22fa2321864fcbd21db7b56db18d73751e899, Netlify production deployment 6b0f606e2731a972f61fd83a published 2026-12-02T00:08:22.879Z. Authenticated UI confirmed Motor Insurance search = 4 matching records, family intersections Drivers = 0 / Vehicles = 4, Clear preserving Vehicles = 7, All = 53; page 2 followed by search resets to page 1 with total 4. Command Centre now displays Unknown for fleet readiness with the explanation that full requirements are unassessed; verified via actual rendered Opera UI on 2026-12-02.

SA-P03.03 implementation: resource-based Drivers / Vehicles register includes resources with no submitted evidence; exact resource pagination, deterministic creation/id ordering and complete bounded evidence reads. Legacy driver evidence and canonical identity records are accounted separately in metadata; only the latest onboarding dossier matching user, company and driver account type contributes canonical identity evidence. Company general documents are excluded. Same-registration records remain separate by vehicle ID and company. Existing owner-only GET authorization and entity inspectors are reused; no mutation endpoint, production migration, approval, notification, payment or account deletion introduced.

Evidence counts distinguish current verified files, expired, pending, rejected and unavailable records. They are evidence/history counts, not unique requirement satisfaction or complete eligibility. Full assessment remains explicitly Not assessed. Applicable requirement evaluation, missing requirement presentation and backend eligibility integration remain open and must not be claimed complete.

Nine new runtime tests cover evidence semantics, missing files, expiry boundary, empty resource evidence, dossier company/type isolation, duplicate plate preservation, source failure, invalid pagination and owner authorization. The historical static Fleet V3 test required the old document-ledger endpoint literally; updated that routing expectation for the authorized resource-registry replacement, retained and strengthened the no-false-readiness contract. No assertions were disabled and no business security was relaxed.

Controlled rendered visual validation of real page JSX and shared CSS passed at 1440 and 390 px, including both tabs, visible View links, explicit Not assessed, no document overflow. Captures: external evidence directory phase9-fleet-compliance-1440.png and phase9-fleet-compliance-390.png; visually inspected. Fixtures are isolated, removed from source after execution, and never sent to Production. This is not physical phone E2E or live validation of the new endpoint.

Release gates and publication for increment 9 are pending until their results are recovered. Full mandate, full compliance assessment and G01-G08 global acceptance remain incomplete. Previously documented 19 historical fraud/identity failures remain separately open.

Increment 9 prepublication gates recovered: 271/271 selected regression tests across 45 files PASS; changed-file ESLint exit 0; TypeScript exit 0; protected workspace invariant gate PASS; production build exit 0 (phase9-release-regression.log, phase9-lint.log, phase9-typecheck.log, phase9-invariants.log, phase9-build.log). Secret-pattern scan on new/changed implementation files found no matches; staged diff checked, restricted to Super Admin and its tests. Remote MAIN was equal to local baseline before commit.

Additional actual Production read validation of prior Document Review implementation: authenticated View -> Open secure preview rendered an actual image document; content-only screenshot inspected, no signed URL or address bar stored. Preview closed afterward. Normal audited document access is expected; no document decision was executed. Evidence remains outside Git. No claim of PDF-format coverage or all-document testing.

## Increment 10 — Backend driver requirements and operational eligibility (2026-12-02)

Increment 9 deployment confirmed: MAIN 84e2d9b891fe41e195dcd749a5effa56f027d941; Netlify 6b0fe915746b8eb9333f9205 published 2026-12-02T09:51:35.783Z. Authenticated actual Drivers tab shows 6 resources/6 inspector links, Vehicles tab 4/4; compact 600 px and maximized desktop rendered views inspected. Canonical identity evidence and resources with no documents visible. Both KN71FDY records retained separately under distinct company names; no merge or reassignment. Vehicle View opened the read-only Vehicle identity inspector. Anonymous API GET returned 403. Actual captures and live evidence stored outside Git.

Increment 10 reads existing STABLE backend RPCs driver_operational_eligibility and get_missing_onboarding_documents; Production function metadata confirmed read-only volatility/result contracts via SELECT, with no DDL. Backend checks are restricted to current driver page and capped at four concurrent drivers. Personal outstanding requirements exclude general company document families; no empty result is promoted to full compliance. No matching dossier remains explicit. Eligibility is displayed only from a well-formed backend result, separate from evidence counts; missing/error/contradictory responses stay unavailable. Backend blockers use commercial labels with a neutral fallback for unknown codes. Existing owner guard and RPC business authority are unchanged.

Focused runtime coverage includes backend errors, thrown failures, contradictory eligible+blockers, missing dossier, strict success authority, personal/company requirement separation, commercial restriction labels, and API integration distinct from evidence/full-compliance fields. Vehicle full applicability remains unassessed; no MOT/CPC/company requirements are invented in the frontend.

Controlled page rendering at 1440/390 px passed with operational restrictions and unavailable states, expandable requirement details, visible inspector links and no global overflow. Initial compact label wrapped poorly; shortened to Assessment before final validation. Final gate results and increment 10 publication remain pending until recovered. No global RELEASE READY claim.
Actual live inspection also exposed shared entity View actions rendering as plain inline links despite a declared minHeight. Corrected SuperAdmin-only PlatformEntityLink to inline-flex with a real 44 px hit area, navy surface, white 14 px text and the existing inspector URL/authority unchanged. Import scan found no consumers outside Super Admin. Final build must be rerun after this visual correction; an earlier build cannot validate this final source.

Increment 10 final prepublication checks: 280/280 tests across 46 files PASS (phase10-release-regression.log), including 1003-document complete-window coverage and current-page/four-driver concurrency coverage. ESLint, standalone TypeScript, protected invariant gate and final production build all exit 0 (phase10-release-* logs). The earlier successful build preceded the shared View styling correction and was not used as the final publication gate. Final visual fixture asserts actual inspector link height >=44 px, navy background, white text, viewport containment at 1440/390 px, and expandable requirement content. Captures inspected. Secret-pattern scan found no matches; staged source reviewed and restricted to Super Admin/tests. Full requirement assessment for vehicles, full all-page/function coverage, physical-device validation and the separately recorded historical fraud/identity suites remain open.

## Increment 11 — Administrative Vehicle Registry (2026-12-02)

Increment 10: MAIN 2f343a352761411c5e9804f61f36d90a10ca1cfa; Netlify 6b0fee94635e3b9887af92d8 published 2026-12-02T10:14:55.141Z. Authenticated accessible live resource cells report 3 backend-eligible and 3 restricted drivers; matching-dossier absence stays explicit, three eligible drivers report zero outstanding personal requirements. View hit areas measured 45 px. Review requirements disclosure expands. Actual screenshot confirmation of this specific published page remains pending: some capture attempts recorded a blank restored tab or a different already-open Command Centre tab and are not accepted as visual proof. Native address-control navigation now avoids a race between client navigation and an immediate refresh. Controlled responsive rendering is already validated separately, not substituted for live visual evidence.

SA-P03.02: rebuilt Vehicle Registry as six administrative columns, related company/driver text links and one primary View action. Account status, availability and current operational state are separately labelled; GPS is evidence metadata with details in the existing vehicle inspector and does not establish mechanical or compliance health. Specifications/equipment remain accessible in that inspector. Mobile cards and exact resource total enabled. Real registration-only search handles canonical/alternate fields and modern UK spacing/hyphen formatting without altering stored identity or joining same-plate records.

Vehicle API now rejects invalid pagination/search before data reads, checks exact counts and full resource page lengths, reads all related vehicle evidence in bounded 500-row windows, and flags cross-company driver associations without modifying assignments. Evidence totals distinguish verified current, expired, pending, rejected and unavailable records; full applicable requirement evaluation remains explicitly unassessed. Shared complete-evidence reader extracted from the already-tested Fleet path for reuse, preserving count-drift/truncation failure behavior. Governance responses are no-store; no mutation endpoint or Production migration introduced.

Seven new runtime tests cover same-plate separation, company/driver identity and mismatch detection, normalized registration search before paging, 1003 evidence records, absent count/truncated page failures, source failure, invalid query and owner authorization. Existing Fleet/document paging regression tests passed after reader extraction. Controlled real Vehicle Registry JSX/CSS rendering at 1440/390 px passed and captures were inspected: long company wrapping, clear account/availability distinction, warning association text, explicit unassessed compliance, and navy View links at least 44 px high. This fixture covers register rows/header, not the built-in search toolbar or live data. Those require Production checks after publication.

Current gate results: 287/287 tests in 47 files PASS, ESLint exit 0, TypeScript exit 0, protected workspace invariants PASS. Build and increment 11 publication remain pending until recovered. Whole mandate, all inspector history pagination, complete vehicle requirement applicability, physical-phone E2E and global G01-G08 remain open. Do not claim RELEASE READY.
Increment 10 live visual evidence recovered: production-2f343a35-fleet-native-address.png shows the actual published Fleet Compliance page with all six resources, three explicit backend eligible states, three restrictions, canonical evidence counts and navy View actions. Screenshot inspected. Earlier blank/different-tab captures are not the accepted proof. Native direct address navigation avoids the client-navigation/immediate-refresh race in the validation harness; this was not established as a product routing defect.
Increment 11 production build recovered with exit 0 (phase11-build.log), completing the prepublication gates above. Secret-pattern scan found no matches. The increment 10 file named fleet-compact captured a desktop viewport (1868 px), so it is not accepted as new compact-viewport evidence; the actual approved live visual proof remains fleet-native-address, plus separately documented controlled 390 px rendering.

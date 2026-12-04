# Global quality and performance gates
| Gate | Minimum evidence |
|---|---|
| G01 Functional | Route/action inventory and actual results including errors |
| G02 Visual | Screenshots of rendered affected pages, alignment, typography, colour and responsive checks |
| G03 UX | Navigation, loading, empty/error states, keyboard/touch and back behavior |
| G04 Data | Real contract validation, IDs, status transitions, duplicate prevention |
| G05 Security | Server authorization, cross-tenant negative tests, RLS/session/cache checks |
| G06 E2E | Authorized realistic flows on relevant roles/devices; no unintended live writes |
| G07 Regression | Existing and new tests, protected invariants, build, diff review |
| G08 Evidence | Base SHA, diff, commands/results, captures, blockers, next step |
| G09 Performance | Before/after cold/warm, visual feedback and complete-data timing, environment/sample counts |
Targets: feedback <100ms, internal tab <200ms, cached route <500ms, ordinary route <1s, major dashboard/Loads/Quotes/Bookings/Profile/360 <2s, local filter <200ms, API filter <1s. These are proposed acceptance budgets under documented comparable conditions, not measured results. At least five runs per flow; representative real-user sample for p75 INP <=200ms, LCP <=2.5s, CLS <=0.1. Never count skeleton as data-ready. No fabricated samples. Mark each gate PASS/FAIL/NOT VALIDATED/NOT APPLICABLE (justify N/A). RELEASE READY only when all applicable gates pass and publication is authorized.

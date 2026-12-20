# XDrive protected invariants

These rules are mandatory for every agent working in this repository.

## Current owner mandate — 2026-12-19 — XD-HERCULES-FULL-PRODUCTION



For Company Admin, Fleet Manager, Dispatcher, Broker, Customer, Company Driver and Owner Driver, Hercules ORIGINAL is the sole visual and structural authority. XDrive is the functional, commercial, data and security authority. Hercules ORIGINAL is the exclusive visual and structural mandate for these seven workspaces. Transfer original complete pages and dependencies, connect real XDrive services, replace active routes, remove obsolete visual implementations, and validate actual behaviour. Do not approximate Hercules by restyling legacy pages. MAIN modification and production publication are explicitly authorized by the owner for this scope. Super Admin remains protected. Independent projects are unaffected. Preserve authentication, RLS, permissions, data, commercial integrity, functional regressions and applicable quality gates. Production database migrations require schema/history reconciliation and isolated validation before application. No force push, reset or deletion of other agents' work. G01ÔÇôG08 and applicable performance gates remain mandatory. Historical conflicting instructions are SUPERSEDED only within this scope.

Corporate Customer is an independent project, excluded from XD-HERCULES-FULL-PRODUCTION. Its migrations, Job Allocation and release gates must not block the seven Hercules workspaces. Preserve its existing implementation and data; do not deploy its pending migrations as part of Hercules.

## Never revert verified production work

Before modifying any of the files or behaviours below, inspect the current `origin/main`, the relevant regression tests, and the commit history. Do not restore older code, styling, navigation, or permissions merely because it exists on another branch or worktree.

Protected production invariants:

1. GitHub Actions remain disabled. Do not recreate `.github/workflows`. Validation is performed locally with PowerShell before pushing.
2. Live Availability map remains fully interactive:
   - Leaflet pan/drag enabled.
   - plus/minus zoom controls enabled.
   - mouse-wheel zoom enabled. `scrollWheelZoom={false}` is forbidden.
   - marker popups, selected-driver focus, and fitBounds remain enabled.
3. Directory retains shared XDrive functionality, data and permissions across operational workspaces, using original Hercules visual structure.
   - Do not reintroduce duplicate page headers or separate legacy driver Directory markup.
   - Owner Driver Saved Network must retain Save Network / Remove Saved, error reporting, and toggle behaviour.
   - Directory access/navigation decisions for Customer, Broker, Carrier Admin, Fleet Manager, Dispatcher, Owner Driver, and Company Driver must not be reverted without explicit user instruction.
4. Operational typography remains readable:
   - body/labels/metadata minimum 14px / 18px.
   - section/panel titles 16px / 20px.
   - page title 20px / 26px.
   - top navbar 13px / 600 is the only approved operational exception.
5. A change is not PASS until the local PowerShell gate and production build pass.

## Required local gate

Run from the repository root before pushing to `main`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-protected-workspace-invariants.ps1
npm run build
```

If the invariant gate fails, stop and repair the regression. Do not bypass or delete the guard to make a change pass.

## Global governance â€” mandatory entry point
Before edits read docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md, OWNER_DECISIONS_REGISTER.md, GLOBAL_QUALITY_GATES.md, RELEASE_POLICY.md and the relevant project directive under docs/governance/projects/. Existing protected invariants remain mandatory. Record scope, base SHA and authorization; use scripts/verify-global-governance.ps1 with the authorized -Scope and the recorded -BaseRef; the script inventories Git changes automatically. Never use -TestPaths for release evidence. This check supplements, never replaces, existing local gates and real visual/E2E/security/performance evidence. Do not change policy or publish without owner authorization. Resolve conflicting historical instructions explicitly.
Read docs/governance/AGENT_ENTRY_CHECKLIST.md for local hook installation and evidence requirements. Never bypass local guards.

## Active Hercules project directive - 2026-12-20
For XD-HERCULES-FULL-PRODUCTION and authorized commercial recovery, read docs/governance/projects/XDRIVE_HERCULES_MASTER_DIRECTIVE.md as the active project directive. No previous visual or structural directive remains active. Global governance and protected invariants remain mandatory.

Hercules Original is the sole authorized visual and structural authority. Preserve independent project implementations and XDrive functional, commercial, data and security contracts. No alternative visual mandate is authorized.

# Hercules Execution Gate

The seven authorized commercial roles only. Original: port 4179, approved R2 source; destination: port 5315, XDrive Full Release. Protected projects and workspaces remain outside the scope.

## Evidence schema v3 (G01–G08 only)

- `originalPages`: 20 original top-level modules. `requiredOriginalPagesByRole`: the exact role-specific navigation inventory derived from the original source. `originalFiles`: frozen original SHA-256 and dependency edges; `originalBaselineSha256`: digest of that inventory. `detectedOriginalPackages` lists imports detected, not licensed/approved; `originalPackages` must be independently reviewed. Unresolved source dependencies block acceptance.
- `files`: source, sourceSha256, snapshot, snapshotSha256, integrated, integratedSha256. Raw transferred snapshots must match the original bytes; the integrated component may differ for documented authorized functional adaptations. `adaptations` lists type/reason; `adaptationBindingSha256` binds the exact source, snapshot, integrated hashes and adaptation list. Visual changes still require independent G02 verification.
- The TanStack generated router is a functional routing boundary: Next.js replaces it without pulling protected original Super Admin pages into the commercial scope. The directly referenced generated Convex API is inventoried for provenance only; the active implementation must use authorized XDrive services.
- `candidateCommit`, `candidateTree`: exact tested code commit/tree; only the evidence manifest and evidence artifacts may change after that commit. All snapshots and artifacts must be tracked.
- `pages`: each active route-role pair, with kind page/redirect/denied, routeSha256 and reason for non-page; page entries identify original source/component and active layouts. All authorized original pages must be activated for each role.
- `evidence`: G01–G08 only; JSON record binds role, route, gate, candidate commit/tree, PASS checks, raw hashed artifacts, observedAt and expiresAt in UTC. A conservative maximum evidence lifetime of 7 days is enforced; changes to the candidate invalidate evidence immediately. G01/G04/G05/G06 require authenticated non-mock evidence; G05 requires tested cross-tenant denial. G02 requires two image captures and separate DOM, computed-style and geometry comparison artifacts with no unauthorized differences.
- `signature`: Ed25519 signature over canonical sorted-key JSON excluding signature, using HERCULES_GUARDIAN_PUBLIC_KEY supplied independently. Do not store the private signing key in Git. A trusted reviewer must validate real browser/test content, source provenance, permissions and licensing before signing. Automated static and synthetic tests are not commercial validation.

Run `node scripts/hercules-execution-gate.mjs --freeze-original` only from the authorized Windows checkout and only for an unpopulated evidence manifest. It records the actual original inventory; it never changes Hercules Original or grants a release. Re-freezing a changed baseline is rejected. The gate itself runs with no arguments; a clean, signed, candidate-bound manifest is required. `--self-test` proves synthetic acceptance and rejection logic, not product acceptance.

Incremental publication is not conditioned on this full-workspace audit or evidence signature. The audit stays available for optional full-release certification. Existing migration checks, authorization policy tests, typecheck, build, runtime asset validation, protected-workspace checks and Git safeguards remain in force. A partial release must not be reported as full-workspace certification.

Current state: source baseline frozen; commercial evidence and candidate mapping not yet fully provided. RELEASE BLOCKED.

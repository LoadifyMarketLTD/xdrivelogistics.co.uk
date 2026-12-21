# Hercules Execution Gate

The seven authorized roles only. Original is the authorized R2 source on port 4179; the destination is XDrive Full Release. Protected workspaces and projects are excluded.

## Release evidence format v2

The verifier blocks an empty manifest, missing original files, missing dependency mappings, unmatched routes, unverified activation, legacy/demo identifiers, absent or stale evidence, unauthorized visual changes and performance failures. It does **not** generate commercial evidence.

- `candidateCommit` and `candidateTree`: exact tested code commit/tree. Only the manifest and files under `docs/governance/hercules-evidence/` may change after that commit. All evidence and snapshots must be tracked.
- `originalPages`: complete original top-level route inventory; `originalPackages`: reviewed external import specifiers.
- `files`: source path, snapshot path, sourceSha256, integrated path, integratedSha256, adaptations (type and reason). Map transitively imported source modules, including the original shell. Local verification checks the source bytes; remote verification checks signed source hashes against tracked snapshots.
- `pages`: every active route-role pair; kind page/redirect/denied, reason for non-page, routeSha256; for page: source, component, layouts. All original pages must be activated.
- `evidence`: G01–G09 records per route-role, each with file and sha256. JSON record binds gate, role, route, candidateCommit, candidateTree, PASS checks and raw hashed artifacts. G01/G04/G05/G06 require authenticated=true and mocked=false; G05 requires crossTenantDenied=true; G02 requires both original/integrated captures and zero unauthorized differences; G09 requires measured metrics within maximum thresholds.
- `signature`: Ed25519 signature over canonical sorted-key JSON excluding signature. The independent reviewer key is supplied through HERCULES_GUARDIAN_PUBLIC_KEY (PEM). Never store a signing private key in the repository. The reviewer must verify original provenance, render activation, test authenticity, visual/structural parity, licensing, and performance before signing. Automated import-graph checks are necessary, not proof of rendered behavior.

Run from repository root: `node scripts/hercules-execution-gate.mjs`. A clean checkout and an independently reviewed manifest are mandatory. `--self-test` exercises isolated synthetic fixture success and deliberate rejection cases; it is not release evidence. No changes to Hercules Original or commercial data are made by the verifier. No release authorization is implied by local checkpoints.

Current state: no signed commercial evidence has been supplied; release BLOCKED.

## Existing release controls

The existing pre-push hook invokes the verifier with the remote MAIN SHA; Netlify production invokes it before the existing build checks with HERCULES_PUBLISHED_BASE_SHA. This environment value must be independently reconciled with the currently published deployment; missing, unknown or unrelated SHAs block production builds. Only strictly independent paths may skip Hercules validation, and shared/unknown paths require it. The local hook is not remote enforcement. Do not configure a production deployment or enable hooks over another agent?s dirty worktree until deployment and repository controls are verified. Local checkpoints do not require a signed release manifest.

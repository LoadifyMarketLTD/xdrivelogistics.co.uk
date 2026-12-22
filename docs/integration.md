# Integration into XDrive's platform

The laboratory never connects to XDrive systems. Integration is done by
XDrive's own engineers in XDrive's repository.

## 1. What to copy

| Copy as-is | Then |
|---|---|
| `src/domain/` (with its `*.test.ts`) | Run the tests in your repo; they need only Vitest |
| `src/lib/export-core.ts`, `src/lib/export-documents.ts`, `src/lib/format.ts` | Pass your own `issuer`, logo, jsPDF and autotable |
| `src/lib/export-samples.test.ts` | Optional: regenerates and checks sample files |

Do not copy: `src/lib/demo/`, `src/lib/tenant-config.ts`, the demo role
cookie, the in-memory adapters, `convex/`.

Screens in `src/components/` and `src/routes/` are a reference for layout and
behaviour (signature pad, POD capture, lifecycle timeline, job sheet), not
drop-in Next.js code.

## 2. Path alias

Domain files import each other with `@/domain/...` or relative paths. Map
`@/` to your source root, or rewrite to relative imports.

## 3. Adapters to implement (`src/domain/ports.ts`)

| Port | Production implementation |
|---|---|
| `OpsRepository` | Supabase. Per-company RLS. Each command and its audit entry written in one transaction, authorised on the server, idempotent by request id |
| `ReferenceAllocator` | Postgres sequences per reference kind |
| `EvidenceStore` | Private storage bucket with signed URLs. Set `persisted: true` only after the upload succeeds |
| `DistanceProvider` | Routing provider. Report `estimated: false` only for routed distances |
| `TileConfig` | Your licensed map provider |

Run `src/domain/ports.test.ts` against your adapters: the contract tests
define the behaviour each must keep.

## 4. Issuer identity

Load a `DocumentIssuer` (`src/domain/issuer.ts`) for the company issuing each
document from your company records. Missing fields are omitted, never
filled with another company's values.

## 5. Business values

Replace each entry in `src/domain/assumptions.ts` with XDrive's confirmed
value and set `confirmed: true` with the approver. Tests that depend on a
value read it from the register, so they follow the change.

## 6. Moving the code

- Path 1: connect GitHub to the assistant chat, then review the R1 code
  alongside your repository and open a branch and pull request from your side.
- Path 2: download the code archive (account owner, Pro plan) and copy the
  folders above into your repository.

No deployment, domain or production change is authorised from this
laboratory.

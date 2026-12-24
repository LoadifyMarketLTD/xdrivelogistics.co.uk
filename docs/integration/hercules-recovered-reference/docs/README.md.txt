# XDrive Operations Console: R1 source documentation

Development laboratory build. **Not release ready.** Nothing here is
production acceptance. All data is generated demonstration data. The
prototype connects to no XDrive production system and holds no production
credentials.

Strategy C applies: XDrive's own platform (Next.js, Supabase, Netlify,
Stripe, Resend, Flutter, Fresh PWA) is the system of record. This code is a
prototype and a source of portable rules, not a replacement backend. V5 is
reference only: its values are not business rules.

| Document | Contents |
|---|---|
| [registers.md](registers.md) | D1–D22 closure register, N1–N12 defects found during R1 and XDH-018 |
| [validation.md](validation.md) | Gate results G01–G08, test inventory, visual and accessibility evidence, V5 parity |
| [limitations.md](limitations.md) | Known limitations, unconfirmed values, external blockers |
| [integration.md](integration.md) | How to move the domain layer and exports into XDrive's platform |
| [samples.md](samples.md) | Reproducible generation of the PDF, XLSX and CSV sample files |

## Layout

| Path | Role | Portable |
|---|---|---|
| `src/domain/` | Rules, types, lifecycle, diary, pricing, scope, assumptions register, adapter contracts (`ports.ts`), issuer identity | Yes. Imports no React, TanStack, Convex, Hercules or Cloudflare code. Enforced by `portability.test.ts` |
| `src/lib/export-core.ts`, `src/lib/export-documents.ts` | Pure CSV, XLSX and PDF builders | Yes. Dependencies passed in |
| `src/lib/demo/` | Demonstration data generator | No. Replace with the repository adapter |
| `src/lib/tenant-config.ts` | Identity of the single demo tenant | No. Load per issuing company |
| `src/components/`, `src/routes/` | Screens (TanStack Start, React 19, Base UI) | Reference pattern only |
| `src/test/` | Shared screen-test helpers | Test only |
| `convex/` | Sign-in user record only. No business backend by design | No |

## Commands

```bash
pnpm install
pnpm exec vitest run                 # all tests (133)
pnpm exec vitest run --project frontend
pnpm exec tsc -p tsconfig.json --noEmit
pnpm exec eslint .
```

Last verified on 2026-12-06: 10 test files, 133 tests passing; type check,
ESLint, Convex build and app build clean; server render of `/` returns 200.

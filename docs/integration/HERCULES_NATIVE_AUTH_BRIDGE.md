# Hercules native console: authentication bridge

Status: **DRAFT. Not tested against any Supabase project.** Off by default.
Branch: `integration/hercules-native-auth`, base MAIN `39fbfb19dda773a1898c4168650306a582a67961`.
Scope: XD-HERCULES-FULL-PRODUCTION, seven commercial workspaces only. Super Admin is excluded and refused.

## Why it exists

The Hercules native console (TanStack Start, hosted on Hercules) signs users in
with Hercules Auth (OIDC). Every XDrive API route expects an XDrive Supabase
session (`getBearerToken` + `auth.getUser` + `company_memberships`). This bridge
turns a verified Hercules sign-in into a normal XDrive Supabase session for an
explicitly linked account, so **every existing route, membership check and RLS
policy applies unchanged**. It adds no role, permission or data path.

## Flow

1. **Link (once per user).** A signed-in XDrive user calls
   `POST /api/auth/hercules/link` with their own XDrive bearer token and a
   Hercules ID token in the body. Both must be valid. Stores
   `token_identifier -> user_id` in `hercules_identity_links`.
   No email-based auto-linking: a matching email can never claim an account.
   `DELETE` on the same route revokes.
2. **Exchange (each session).** The Hercules console backend calls
   `POST /api/auth/hercules/exchange` server-to-server with `{ herculesIdToken }`.
   The route verifies the token, requires an unrevoked link, an active profile
   and a non-owner role, then mints a Supabase session for that user
   (`auth.admin.generateLink` magiclink, redeemed immediately with
   `verifyOtp`; no email is sent; the hashed token is never returned).
   Returns `{ accessToken, refreshToken, expiresAt, userId }`.
3. **Use.** The console backend calls existing routes with
   `Authorization: Bearer <accessToken>` and refreshes with the refresh token.
   Tokens stay on the Hercules backend; they never reach the browser.

## Token verification (`lib/server/herculesIdToken.ts`)

- No new dependency. Web Crypto, RS256 and ES256 only; `none`/HMAC refused.
- Keys from the issuer's discovery document over HTTPS; `jwks_uri` must be on
  the issuer host; redirects refused; 5 s timeout; 10 min key cache, one forced
  refresh on unknown `kid`.
- Checks `iss`, `aud`, `azp` (multi-audience), `exp`, `nbf`, `iat` (60 s skew), `sub`.
- Claims are checked before any network call.

## Configuration (server-only environment variables)

| Name | Value | Notes |
|---|---|---|
| `HERCULES_BRIDGE_ENABLED` | `true` | Anything else keeps both routes at 503. |
| `HERCULES_OIDC_ISSUER` | `https://<app-id>.hercules-auth.com` | The console's Hercules Auth authority. Supplied by Hercules for the test app. |
| `HERCULES_OIDC_CLIENT_ID` | Hercules client id | Must equal the ID token `aud`. |

Existing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` are reused. None is shared with Hercules.

## Database

`supabase/migrations/20261223120000_hercules_identity_links.sql`: one table,
RLS enabled, `anon`/`authenticated` revoked, `service_role` only (same pattern as
`network_groups`). **Apply to an isolated test project first.** Production needs
the governance schema/history reconciliation before application.

## Tests

- `__tests__/herculesIdToken.test.ts` (10): real RSA/EC keys; valid RS256/ES256;
  wrong key, tampered payload, alg none/HS256, wrong iss/aud/azp, expiry/nbf,
  unknown kid (single refresh), malformed, cross-host JWKS.
- `__tests__/herculesBridgeRoutes.test.ts` (12): disabled by default, linked
  success, no hashed-token leak, invalid token, unlinked/revoked, Super Admin and
  inactive refused, session/user mismatch, link requires own XDrive session,
  no identity takeover (409), owner cannot link.

Evidence recorded by the author: both files pass (22/22) under Vitest 4.1.12 with
a local stand-in for `next/server` (Next.js not installed in the author's
environment). **Not yet run in this repository's own toolchain.** The required
local gate (`verify-protected-workspace-invariants.ps1`, `npm run build`,
`npm run typecheck`) has not been run by the author and must be run by an XDrive
developer before review.

## What XDrive developers must provide or do

1. Run the local gate, typecheck, build and `npx vitest run __tests__/hercules*` on this branch.
2. An isolated, non-production Supabase project with MAIN's migrations, plus this migration.
3. A non-production XDrive deployment (e.g. a Netlify branch deploy of this branch) pointed at that project, with the three variables above.
4. Test accounts for all seven workspaces across at least two companies (for cross-tenant denial).
5. Stripe in test mode on that deployment.
6. Confirm the Supabase magic-link exchange is acceptable under your auth policy (alternative: a short-lived custom JWT signed with the project JWT secret, which would need separate authorisation).
7. Review and approve; this pull request must not be merged by the author.

## Out of scope / not done

- No production configuration, secret, deployment or migration.
- No change to existing routes, RLS, roles, CI/CD or workflows.
- Realtime: Supabase Realtime is not used by the console; polling or webhooks are a separate decision.
- Post Load and Broker Invoice Pro remain the existing XDrive implementations.

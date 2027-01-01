# Known limitations and external blockers

## Limitations of this build

- **No persistence.** State lives in memory per browser session and resets on reload.
- **No server authorisation.** The workspace is a demo persona chosen in the browser. Client checks are UX, not security.
- **Evidence is session-only.** Signatures and photos are object URLs, never uploaded. Records say so (`persisted: false`).
- **Distances are estimates** (scaled straight line).
- **Positions are simulated.** No device feed.
- **Map tiles** use public OpenStreetMap tiles, not for production traffic.
- **Messenger and alerts** are session-only. No push, email or SMS.
- **References** use max+1 in one session; not safe under concurrency.
- **Fonts and colours**: Instrument Sans and JetBrains Mono are stand-ins. Only navy `#0B2F6B`, white and orange `#F79502` are supplied.
- **Accessibility**: colour contrast, full keyboard order and device screen readers are not automatically tested.
- **Timezones**: exports use the UK zone; the browser displays local time.

## Unconfirmed business values

All live in `src/domain/assumptions.ts` with `confirmed: false` and a named
owner. None is a rule. Do not treat any as XDrive policy:

- VAT tax codes and default tax code (XDrive finance)
- Payment terms (XDrive finance)
- Broker pricing: manual entry, no margin (XDrive commercial)
- Quote range (XDrive commercial)
- Vehicle payloads and maximum posting weight (XDrive operations)
- Daily driving reference hours, shown not enforced (XDrive compliance)
- Document expiry: none invented (XDrive compliance)
- Compliance document rules: shown, not enforced (XDrive compliance)
- POD photo limits and signature requirement (XDrive operations / engineering)
- Reference formats (XDrive operations)

The issuer identity (`src/lib/tenant-config.ts`) is tenant configuration, not
a platform value. No VAT registration number has been supplied.

## External blockers (cannot be resolved inside this laboratory)

| Blocker | Needed from |
|---|---|
| Persistence, RLS, server authorisation, end-to-end tests (D1, D2, D3, G05, G06) | XDrive: sanitised Supabase schema, RLS, roles and permission contracts |
| Official G01–G08 acceptance criteria | XDrive |
| VAT treatments, payment terms, broker pricing, compliance requirements | XDrive finance, commercial, compliance |
| Official colour and typography specification | XDrive brand |
| Payments (D11) | XDrive Stripe / Pay by Bank accounts |
| Notifications (D12) | XDrive messaging providers |
| Routing provider (D9), production map tiles (D20), evidence storage (D10) | XDrive provider choice and accounts |
| Device testing (camera, GPS, signature on phones) | Physical devices |
| Code archive download | Started by the account owner (Pro plan). Not something the assistant can trigger |

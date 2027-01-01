# XDrive Official Design System V1.0

> **Scope:** this design-system record remains applicable to independent public/native interfaces where authorized. It is not a competing visual authority for authenticated Hercules 4179 workspaces. Their exact original structure, tokens, fonts, controls and geometry take precedence; no workspace visual exception.
Canonical colour authority: xdrive-colour-system-v1.json (18 colours).
Canonical typography and component authority: xdrive-typography-v1.json (17 typography tokens, 9 spacing tokens, 5 action variants).
Fonts: Inter 400/500/600/700, locally bundled Latin and Latin Extended, OFL license. Flutter uses Inter Extended for missing Latin glyphs. Other scripts may use system fallback. Verify with scripts/check-xdrive-design-authority.cjs and the Flutter checkout path.
Latest owner-approved action distribution: Primary royal blue; Commercial gold (Quote Now, Submit Quote); Positive deep green (Accept, Complete Stop); Danger red; Secondary white with navy outline. View on Map assigned primary. Preserve pill geometry and 44px Quote Now at default scaling; permit controlled adaptive card height for readability.
Phase 1: commercial PWA selectors, Flutter theme and selected Fleet card widgets, Driver mobile blueprint initial migration. This is NOT a full 24-domain migration; do not treat remaining old CSS/inline styles or WebView rules as approved. No production release authorized by this checkpoint.

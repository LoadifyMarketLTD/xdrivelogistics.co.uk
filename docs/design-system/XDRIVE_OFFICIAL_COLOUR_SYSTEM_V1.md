# XDrive Official Colour System V1.0

> **Scope:** this design-system record remains applicable to independent public/native interfaces where authorized. It is not a competing visual authority for authenticated Hercules 4179 workspaces. Their exact original structure, tokens, fonts, controls and geometry take precedence; no workspace visual exception.

Canonical design specification for Flutter, Driver Web and PWA. Light identity only. CX Fleet is a functional reference, not a colour source.

## Colour tokens

| Token | HEX |
|---|---|
| deepNavy | #0A234F |
| primaryBlue | #0B2F6B |
| royalBlue | #0E3FA9 |
| actionBlue | #1D57D8 |
| xdriveGold | #F5A300 |
| premiumGold | #D4AF37 |
| actionGreen | #16A34A |
| deepGreen | #1F7A3D |
| lightGreen | #4CAF50 |
| dangerRed | #C62828 |
| warningAmber | #F59E0B |
| trackingTeal | #0D9488 |
| pureWhite | #FFFFFF |
| lightCanvas | #F4F6F8 |
| softGrey | #E5E7EB |
| charcoal | #1A1F2B |
| primaryText | #1F2937 |
| secondaryText | #4B5563 |

## Operational role assignment

- header: deepNavy
- navigationActive: royalBlue
- link: actionBlue
- primaryBrand: primaryBlue
- accent: xdriveGold
- premiumAccent: premiumGold
- positiveAction: deepGreen
- positiveActionHighlight: actionGreen
- successIndicator: lightGreen
- mapAction: deepNavy
- detailAction: xdriveGold
- destructiveAction: dangerRed
- warning: warningAmber
- trackingIndicator: trackingTeal
- surface: pureWhite
- canvas: lightCanvas
- divider: softGrey
- text: primaryText
- mutedText: secondaryText
- strongText: charcoal

## Button colour pairs

| Action | Background | Foreground |
|---|---|---|
| quoteNow | #1F7A3D | #FFFFFF |
| submitQuote | #1F7A3D | #FFFFFF |
| accept | #1F7A3D | #FFFFFF |
| completeStop | #1F7A3D | #FFFFFF |
| submitPod | #1F7A3D | #FFFFFF |
| viewMap | #0A234F | #FFFFFF |
| viewDetails | #F5A300 | #0A234F |
| invoiceAction | #F5A300 | #0A234F |
| decline | #C62828 | #FFFFFF |
| cancelQuote | #C62828 | #FFFFFF |
| activeTab | #0E3FA9 | #FFFFFF |
| inactiveTab | #E5E7EB | #0A234F |
| brightGreenAction | #16A34A | #0A234F |

Deep Green with white text provides 5.37:1 contrast; bright Action Green with navy text provides 4.66:1. Do not use small white text on bright green (3.30:1). Premium Gold is an accent, not an alternate CTA background. Red is reserved for destructive actions and errors. Green is for positive progression. Existing dimensions, font size, padding and spacing remain unchanged. Quote Now reference height 44 px. Full pill geometry for action controls; large cards retain normal rounded corners. Disabled actions must remain distinguishable and disabled.

## Migration protection

Original sources and legacy configurations remain unchanged in this checkpoint. The versioned specification is not yet wired into runtime; implementation, regression tests and device validation are required before deployment. No Super Admin, database or business logic changes.

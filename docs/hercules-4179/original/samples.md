# Reproducing the sample files

The sample PDF, XLSX and CSV files are produced by a test, so anyone can
regenerate identical files from the source.

## Generate

```bash
pnpm install
pnpm exec vitest run src/lib/export-samples.test.ts
```

Files are written to the operating system temp folder, under `r1-samples`
(`os.tmpdir()`, e.g. `/tmp/r1-samples` on Linux and macOS,
`%TEMP%\r1-samples` on Windows):

| File | Contents |
|---|---|
| `invoices-sample.csv` | Header plus every demo sales invoice (up to 60) and two hostile rows. UTF-8 BOM, CRLF, numbers numeric, formula text neutralised (`'=HYPERLINK…`, `'@SUM…`) |
| `invoices-sample.xlsx` | Real workbook. Money `#,##0.00`, negative amounts numeric, header rows frozen |
| `invoices-sample.pdf` | Multi-page table. Logo, title, demo label and UK timestamp on each page; issuer footer; "Page x of y" |
| `pod-sample.pdf` | Proof of delivery for one stop. States "Generated demonstration record", never "Stored" |

These are the four file names the test writes.

## Determinism

- Data: `generateDemoData(Date.UTC(2026, 11, 6, 10, 0))` with a fixed seed.
- Export time: fixed at 06 Dec 2026, 10:00 GMT.
- Issuer: `DEMO_TENANT_ISSUER`.

Content is the same on every run. PDF bytes can differ slightly between
library versions (creation metadata, compression), so compare the content
checks in the test, not file hashes.

## What the test verifies after writing

- CSV: BOM present, numbers unquoted, formula guard on text only.
- XLSX: workbook opens, numeric cells typed as numbers.
- PDF: page count above 1, `Page n of n`, demo label once per page, UK
  timestamp, issuer footer, logo embedded once. Compressed streams are
  inflated before checking text.
- A second tenant's PDF footer contains none of XDrive's identifiers.

## From the running app

Any Export button (for example Finance, Jobs, Audit) produces the same
formats with live session data.

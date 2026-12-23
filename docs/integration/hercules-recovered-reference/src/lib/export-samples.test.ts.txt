// @vitest-environment node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import writeXlsxFile from "write-excel-file/node";
import { describe, expect, it } from "vitest";
import { generateDemoData } from "@/lib/demo/generate.ts";
import { podSections } from "./download.ts";
import { buildCsv, DEMO_NOTE, pounds, sanitizeCell, sanitizeText, type ExportTable } from "./export-core.ts";
import { buildDocumentPdf, buildTablePdf, xlsxOptions, xlsxSheet } from "./export-documents.ts";
import { DEMO_TENANT_ISSUER } from "./tenant-config.ts";

const NOW = Date.UTC(2026, 11, 6, 10, 0);
const EXPORTED = new Date(NOW);
// Real files are written here so they can be inspected after the run.
const OUT = join(tmpdir(), "r1-samples");
const logo = `data:image/png;base64,${readFileSync(join(process.cwd(), "public/brand/xdrive-logo-primary.png")).toString("base64")}`;
const deps = { JsPDF: jsPDF, autoTable: autoTable as (doc: jsPDF, o: Record<string, unknown>) => void, logo, issuer: DEMO_TENANT_ISSUER };

const data = generateDemoData(NOW);
const invoices: ExportTable = {
  filename: "invoices-sample",
  title: "Sales invoices",
  header: ["Invoice", "Customer", "Issued", "Net GBP", "VAT GBP", "Total GBP", "Tax code", "Note"],
  rows: [
    ...data.invoices.slice(0, 60).map((i) => [i.number, i.customer, i.issuedAt.slice(0, 10), pounds(i.netPence), pounds(i.vatPence), pounds(i.netPence + i.vatPence), i.taxCode, ""]),
    // Hostile and edge-case rows: formula text, a credit note, an empty cell.
    ["INV-INJECT", "=HYPERLINK(\"http://x\",\"click\")", "2026-12-06", -125.5, -25.1, -150.6, "UK_STANDARD", "+cmd|' /C calc'!A0"],
    ["INV-EMPTY", "@SUM(A1)", "2026-12-06", 0, 0, 0, "UK_ZERO", null],
  ],
};

/** Raw PDF text plus every inflated FlateDecode stream, so drawn text can be checked. */
function pdfText(buf: Buffer): string {
  const raw = buf.toString("latin1");
  const parts = [raw];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf("endstream", start);
    try {
      parts.push(inflateSync(buf.subarray(start, end)).toString("latin1"));
    } catch {
      // Not a deflate stream (for example raw image data).
    }
  }
  return parts.join("\n");
}
const pageCount = (buf: Buffer) => (pdfText(buf).match(/\/Type \/Page\b/g) ?? []).length;

describe("formula injection guard", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"])("prefixes text %j", (v) => {
    expect(sanitizeText(v)).toBe(`'${v}`);
  });
  it("leaves numbers numeric, including negatives", () => {
    expect(sanitizeCell(-125.5)).toBe(-125.5);
    expect(sanitizeCell(0)).toBe(0);
  });
  it("leaves ordinary text and empty cells alone", () => {
    expect(sanitizeCell("Leeds")).toBe("Leeds");
    expect(sanitizeCell(null)).toBeNull();
    expect(sanitizeCell(Number.NaN)).toBeNull();
  });
});

describe("real sample files", () => {
  mkdirSync(OUT, { recursive: true });

  it("writes a CSV that keeps numbers numeric and neutralises formulas", () => {
    const csv = buildCsv(invoices.header, invoices.rows);
    writeFileSync(join(OUT, "invoices-sample.csv"), csv, "utf8");
    const lines = readFileSync(join(OUT, "invoices-sample.csv"), "utf8").replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe("Invoice,Customer,Issued,Net GBP,VAT GBP,Total GBP,Tax code,Note");
    expect(lines).toHaveLength(invoices.rows.length + 2);
    const inject = lines.find((l) => l.startsWith("INV-INJECT"));
    expect(inject).toBe(`INV-INJECT,"'=HYPERLINK(""http://x"",""click"")",2026-12-06,-125.5,-25.1,-150.6,UK_STANDARD,'+cmd|' /C calc'!A0`);
    expect(lines.find((l) => l.startsWith("INV-EMPTY"))).toBe("INV-EMPTY,'@SUM(A1),2026-12-06,0,0,0,UK_ZERO,");
  });

  it("writes a real XLSX workbook", async () => {
    const buf = await writeXlsxFile(xlsxSheet(invoices, EXPORTED), xlsxOptions(invoices)).toBuffer();
    writeFileSync(join(OUT, "invoices-sample.xlsx"), buf);
    // XLSX is a zip: check the signature and the worksheet part names.
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    expect(buf.includes("xl/worksheets/sheet1.xml")).toBe(true);
    expect(buf.includes("xl/styles.xml")).toBe(true);
  });

  it("writes a multi-page table PDF with header, footer and page numbers on every page", () => {
    const big: ExportTable = { ...invoices, filename: "invoices-sample", rows: [...invoices.rows, ...invoices.rows, ...invoices.rows] };
    const buf = Buffer.from(buildTablePdf(big, deps, EXPORTED).output("arraybuffer"));
    writeFileSync(join(OUT, "invoices-sample.pdf"), buf);
    const text = pdfText(buf);
    const pages = pageCount(buf);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(pages).toBeGreaterThan(1);
    expect(text).toContain(`Page ${pages} of ${pages}`);
    expect((text.match(new RegExp(DEMO_NOTE.slice(0, 30), "g")) ?? []).length).toBe(pages);
    // Footer comes from the issuing tenant's own configuration.
    expect(text).toContain("Company No. 13171804");
    expect(text).not.toContain("VAT No.");
    expect(text).toContain("'=HYPERLINK");
    expect(text).toMatch(/Exported 06 Dec 2026, 10:00 GMT/);
    // The logo is embedded once (plus its alpha mask), not once per page.
    expect((text.match(/\/Subtype \/Image/g) ?? []).length).toBeLessThanOrEqual(2);
  });

  it("prints only the issuer fields that were supplied, for any tenant", () => {
    const issuer = { legalName: "Example Haulage Ltd", companyNumber: null, vatNumber: null, registeredIn: null };
    const text = pdfText(Buffer.from(buildTablePdf(invoices, { ...deps, issuer }, EXPORTED).output("arraybuffer")));
    expect(text).toContain("Example Haulage Ltd");
    expect(text).not.toContain("13171804");
    expect(text).not.toContain("Company No.");
  });

  it("R2: writes a purchase ledger CSV carrying VAT treatment, buyer approval and partial delivery", () => {
    const header = ["Invoice", "Net GBP", "VAT GBP", "VAT treatment", "Buyer approved", "Partial delivery"];
    const src = data.invoices.slice(0, 20);
    const rows = [
      ...src.map((i) => [i.number, pounds(i.netPence), pounds(i.vatPence), i.taxCode, i.approvedAt?.slice(0, 10) ?? "", i.partial ? "Yes" : "No"]),
      ["INV-PARTIAL", 200, 40, "standard", "2026-12-06", "Yes"],
    ];
    const csv = buildCsv(header, rows);
    writeFileSync(join(OUT, "r2-purchase-ledger-sample.csv"), csv, "utf8");
    const lines = readFileSync(join(OUT, "r2-purchase-ledger-sample.csv"), "utf8").replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe(header.join(","));
    expect(lines.find((l) => l.startsWith("INV-PARTIAL"))).toBe("INV-PARTIAL,200,40,standard,2026-12-06,Yes");
    // Every generated invoice uses one of the five VAT treatments from main.
    const allowed = new Set(["standard", "reduced", "zero_rated", "reverse_charge", "not_registered"]);
    expect(src.every((i) => allowed.has(i.taxCode))).toBe(true);
  });

  it("R2 regression (N-01): no invoice is issued, approved or paid after the demo clock", () => {
    for (const i of data.invoices) {
      const events = [i.issuedAt, i.approvedAt, i.paidAt].filter((d): d is string => d !== null);
      for (const d of events) expect(Date.parse(d)).toBeLessThanOrEqual(NOW);
      if (i.approvedAt) expect(Date.parse(i.approvedAt)).toBeGreaterThanOrEqual(Date.parse(i.issuedAt));
      if (i.paidAt && i.approvedAt) expect(Date.parse(i.paidAt)).toBeGreaterThanOrEqual(Date.parse(i.approvedAt));
    }
  });

  it("writes a proof of delivery PDF that states evidence storage honestly", () => {
    const pod = data.pods.find((p) => p.status === "captured");
    const job = data.jobs.find((j) => j.id === pod?.jobId);
    if (!pod || !job) throw new Error("no captured POD");
    const buf = Buffer.from(buildDocumentPdf(`Proof of delivery - ${job.reference}`, podSections(job, pod), deps, EXPORTED).output("arraybuffer"));
    writeFileSync(join(OUT, "pod-sample.pdf"), buf);
    const text = pdfText(buf);
    expect(pageCount(buf)).toBe(1);
    expect(text).toContain(job.reference);
    expect(text).toContain("Generated demonstration record");
    expect(text).not.toMatch(/\bStored\b/);
    expect(text).toContain("Page 1 of 1");
  });
});

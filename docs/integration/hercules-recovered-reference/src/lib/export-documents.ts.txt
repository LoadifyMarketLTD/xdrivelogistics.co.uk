import type { jsPDF } from "jspdf";
import type { CellObject, SheetData } from "write-excel-file/universal";
import { formatStamp } from "./format.ts";
import { issuerFooter, type DocumentIssuer } from "@/domain/issuer.ts";
import { DEMO_NOTE, sanitizeCell, sanitizeText, type ExportTable } from "./export-core.ts";

/**
 * Pure document builders shared by browser downloads and the sample-file
 * tests. They take their dependencies as arguments so they run anywhere.
 */

const NAVY: [number, number, number] = [11, 47, 107];
const ORANGE: [number, number, number] = [247, 149, 2];

/** Columns whose header ends in "GBP" hold money: 2dp number format in Excel. */
const isMoney = (header: string) => /\bGBP\b/.test(header);

export function xlsxSheet(t: ExportTable, exportedAt: Date): SheetData {
  const headerRow: CellObject[] = t.header.map((h) => ({ value: sanitizeText(h), fontWeight: "bold", color: "#FFFFFF", backgroundColor: "#0B2F6B" }));
  const body = t.rows.map((r) =>
    r.map((v, i): CellObject | null => {
      const c = sanitizeCell(v);
      if (c === null) return null;
      if (typeof c === "number") return { value: c, type: Number, ...(isMoney(t.header[i] ?? "") ? { format: "#,##0.00" } : {}) };
      return { value: c, type: String };
    }),
  );
  return [
    [{ value: DEMO_NOTE, fontWeight: "bold" }],
    [{ value: `${t.title} · exported ${formatStamp(exportedAt)}` }],
    headerRow,
    ...body,
  ];
}

export const xlsxOptions = (t: ExportTable) => ({
  sheet: t.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
  stickyRowsCount: 3,
  columns: t.header.map((h) => ({ width: Math.max(12, Math.min(40, h.length + 6)) })),
});

type PdfDeps = {
  JsPDF: typeof jsPDF;
  autoTable: (doc: jsPDF, options: Record<string, unknown>) => void;
  logo: string | null;
  /** Tenant that issues the document; its own identity goes in the footer. */
  issuer: DocumentIssuer;
};

const cellText = (v: unknown) => {
  const c = sanitizeCell(v as string | number | null | undefined);
  if (c === null) return "";
  return typeof c === "number" ? c.toLocaleString("en-GB", { maximumFractionDigits: 2 }) : c;
};

/** Header (logo, title, demo label, UK timestamp) and footer (company, page x of y) on every page. */
function frame(doc: jsPDF, title: string, deps: PdfDeps, exportedAt: Date) {
  const { logo } = deps;
  const footer = issuerFooter(deps.issuer);
  const pages = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (logo) doc.addImage(logo, "PNG", 14, 10, 36, 12.3, "xdrive-logo", "FAST");
    doc.setFont("helvetica", "bold").setFontSize(14).setTextColor(...NAVY).text(title, 14, 32);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(120, 53, 15).text(DEMO_NOTE, 14, 38);
    doc.setTextColor(100).text(`Exported ${formatStamp(exportedAt)}`, width - 14, 16, { align: "right" });
    doc.setDrawColor(...ORANGE).setLineWidth(0.6).line(14, height - 10, width - 14, height - 10);
    doc.setFontSize(7).setTextColor(120).text(footer, 14, height - 6);
    doc.text(`Page ${p} of ${pages}`, width - 14, height - 6, { align: "right" });
  }
}

export function buildTablePdf(t: ExportTable, deps: PdfDeps, exportedAt: Date): jsPDF {
  const doc = new deps.JsPDF({ orientation: t.header.length > 6 ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
  const money = t.header.map(isMoney);
  deps.autoTable(doc, {
    startY: 42,
    margin: { top: 42, bottom: 16 },
    head: [t.header.map(sanitizeText)],
    body: t.rows.map((r) => r.map(cellText)),
    styles: { fontSize: 7.5, cellPadding: 1.6, overflow: "linebreak" },
    headStyles: { fillColor: NAVY, textColor: 255 },
    alternateRowStyles: { fillColor: [246, 248, 251] },
    columnStyles: Object.fromEntries(money.map((m, i) => [i, m ? { halign: "right" } : {}])),
  });
  frame(doc, t.title, deps, exportedAt);
  return doc;
}

export type DocSection = { heading: string; rows: Array<[string, string]> };

/** A key-value document (proof of delivery, statement) as a real paginated PDF. */
export function buildDocumentPdf(title: string, sections: DocSection[], deps: PdfDeps, exportedAt: Date): jsPDF {
  const doc = new deps.JsPDF({ unit: "mm", format: "a4", compress: true });
  let y = 44;
  for (const s of sections) {
    deps.autoTable(doc, {
      startY: y,
      margin: { top: 42, bottom: 16 },
      head: [[sanitizeText(s.heading), ""]],
      body: s.rows.map(([k, v]) => [sanitizeText(k), sanitizeText(v)]),
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: NAVY, textColor: 255 },
      columnStyles: { 0: { cellWidth: 55, textColor: [90, 100, 120] } },
      theme: "grid",
    });
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y += 6;
  }
  frame(doc, title, deps, exportedAt);
  return doc;
}

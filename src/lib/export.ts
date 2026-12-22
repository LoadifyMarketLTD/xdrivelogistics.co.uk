import { buildCsv, type ExportTable } from "./export-core.ts";
import { DEMO_TENANT_ISSUER } from "./tenant-config.ts";
import { buildDocumentPdf, buildTablePdf, xlsxOptions, xlsxSheet, type DocSection } from "./export-documents.ts";

export type { ExportCell, ExportTable } from "./export-core.ts";
export type ExportFormat = "csv" | "xlsx" | "pdf";

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Revoke after the click has been handled so the download is not cancelled.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadLogo(): Promise<string | null> {
  try {
    const blob = await (await fetch("/brand/xdrive-logo-primary.png")).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Loaded on demand so the PDF and spreadsheet writers never ship in the initial bundle.
async function pdfDeps() {
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadLogo()]);
  return { JsPDF: jsPDF, autoTable: autoTable as (doc: InstanceType<typeof jsPDF>, o: Record<string, unknown>) => void, logo, issuer: DEMO_TENANT_ISSUER };
}

export function downloadCsv(filename: string, t: Pick<ExportTable, "header" | "rows">) {
  save(new Blob([buildCsv(t.header, t.rows)], { type: "text/csv;charset=utf-8" }), filename);
}

/** Exports one table as CSV, Excel or PDF. Every format carries the demo label. */
export async function exportTable(format: ExportFormat, t: ExportTable) {
  const now = new Date();
  if (format === "csv") return downloadCsv(`${t.filename}.csv`, t);
  if (format === "xlsx") {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    return writeXlsxFile(xlsxSheet(t, now), xlsxOptions(t)).toFile(`${t.filename}.xlsx`);
  }
  buildTablePdf(t, await pdfDeps(), now).save(`${t.filename}.pdf`);
}

/** Key-value document (POD, statement) as a branded, paginated PDF. */
export async function exportDocumentPdf(filename: string, title: string, sections: DocSection[]) {
  buildDocumentPdf(title, sections, await pdfDeps(), new Date()).save(filename);
}

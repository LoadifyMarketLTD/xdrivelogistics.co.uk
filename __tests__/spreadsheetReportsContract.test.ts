import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readXlsxSheetRows } from '../lib/spreadsheetExport';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('XDrive spreadsheet reports contract', () => {
  it('exports real XLSX workbooks with XDrive formatting and worksheet controls', () => {
    const source = read('lib/spreadsheetExport.ts');
    expect(source).toContain("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(source).toContain("await import('exceljs/dist/exceljs.min.js')");
    expect(source).toContain("state: 'frozen'");
    expect(source).toContain('sheet.autoFilter');
    expect(source).toContain("workbook.company = 'XDrive Logistics Ltd'");
  });

  it('reads native Excel time cells as HH:MM instead of rejecting normal Excel time formatting', async () => {
    const { Workbook } = await import('exceljs');
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Bookings');
    sheet.getCell('A1').value = 0.3958333333333333;
    sheet.getCell('A1').numFmt = 'hh:mm';
    const buffer = await workbook.xlsx.writeBuffer();
    const rows = await readXlsxSheetRows(buffer as unknown as ArrayBuffer, 'Bookings');
    expect(rows[0]?.[0]).toBe('09:30');
  });

  // XDrive uses the browser buffer API, not Node WorkbookReader/WorkbookWriter.
  it('round-trips multi-sheet browser workbooks and rejects invalid or missing sheets', async () => {
    const { Workbook } = await import('exceljs/dist/exceljs.min.js');
    const workbook = new Workbook();
    workbook.addWorksheet('Summary').addRow(['Total', 125.5]);
    workbook.addWorksheet('Statement').addRow(['GBP', 125.5]);
    workbook.addWorksheet('Bookings').addRow(['Reference', 'AB123']);
    const buffer = await workbook.xlsx.writeBuffer() as unknown as ArrayBuffer;
    expect(await readXlsxSheetRows(buffer, 'Summary')).toEqual([['Total', '125.5']]);
    expect(await readXlsxSheetRows(buffer, 'Statement')).toEqual([['GBP', '125.5']]);
    expect(await readXlsxSheetRows(buffer, 'Bookings')).toEqual([['Reference', 'AB123']]);
    await expect(readXlsxSheetRows(buffer, 'Missing')).rejects.toThrow('required Missing sheet');
    await expect(readXlsxSheetRows(new Uint8Array([1, 2, 3]).buffer, 'Bookings')).rejects.toThrow();
  });

  it('exposes finance registers as XLSX and a consolidated workbook', () => {
    const source = read('app/admin/AdminWorkspaceModules.tsx');
    expect(source).toContain('Export Full Workbook');
    expect(source).toContain('xdrive-reports-and-data.xlsx');
    expect(source).toContain('Export XLSX');
    expect(source).toContain("name: 'Invoices'");
    expect(source).toContain("name: 'Outstanding'");
    expect(source).toContain("name: 'Jobs'");
    expect(source).toContain("podGenerated: job.pod_generated === true ? 'Yes' : 'No'");
  });

  it('exports filtered finance statements as XLSX', () => {
    const source = read('app/admin/finance/statements/page.tsx');
    expect(source).toContain('onClick={() => void exportStatement()}>Generate');
    expect(source).toContain('disabled={rows.length === 0}');
    expect(source).toContain('return downloadXlsx(');
    expect(source).toContain('rows: rows.map((invoice)');
    expect(source).toContain("name: 'Summary'");
    expect(source).toContain("name: 'Statement'");
  });

  it('surfaces Statements and Reports & Data in company and finance navigation', () => {
    const source = read('lib/workspaceRole.ts');
    expect(source).toContain("label: 'Statements'");
    expect(source).toContain("label: 'Reports & Data'");
    expect(source).toContain("href: '/admin/finance/reports'");
  });

  it('uses the shared XLSX exporter for Broker commercial reporting', () => {
    const source = read('app/broker/reports/page.tsx');
    expect(source).toContain("downloadXlsx");
    expect(source).toContain('Export XLSX');
    expect(source).toContain('xdrive-broker-report-');
    expect(source).not.toContain('Export CSV');
  });

  it('provides controlled XLSX bulk booking import for Customer, Broker and Company workspaces', () => {
    const source = read('app/components/workspace/BulkBookingImport.tsx');
    const routes = read('lib/roleCapabilities.ts');
    expect(source).toContain("type ImportMode = 'customer' | 'broker' | 'admin'");
    expect(source).toContain('xdrive-bulk-booking-import-template.xlsx');
    expect(source).toContain('readXlsxSheetRows');
    expect(source).toContain("fetch('/api/jobs/create'");
    expect(source).toContain('stableImportRowUuid');
    expect(source).toContain('idempotencyKey: row.idempotencyKey');
    expect(source).toContain('Nothing is created during validation.');
    expect(source).toContain('Import stopped at Excel row');
    expect(read('app/admin/bulk-import/page.tsx')).toContain('mode="admin"');
    expect(read('app/customer/bulk-import/page.tsx')).toContain('mode="customer"');
    expect(read('app/broker/bulk-import/page.tsx')).toContain('mode="broker"');
    expect(routes).toContain("prefix: '/admin/bulk-import'");
    expect(routes).toContain("prefix: '/customer/bulk-import'");
    expect(routes).toContain("prefix: '/broker/bulk-import'");
  });
});

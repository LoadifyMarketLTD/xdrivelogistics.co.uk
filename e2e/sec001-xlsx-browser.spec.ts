import {expect, test} from '@playwright/test';
import ExcelJS from 'exceljs';
import {COMPANY,OTHER,mockWorkspace} from './helpers/workspaceRecoveryFixtures';
test.use({channel:'msedge', serviceWorkers:'block', video:'off'});
test.skip(process.env.E2E_VISUAL_FIXTURE!=='true','Local fixture only');
test.setTimeout(90000);
test('Finance Statements downloads filtered numeric workbook with a scoped query',async({page})=>{
  await mockWorkspace(page,'carrier');
  const invoices=[
    {id:'a',company_id:COMPANY,invoice_number:'SEC-A',client_name:'Alpha',amount:120,net_amount:100,vat_amount:20,currency:'GBP',status:'paid',payment_status:'paid',invoice_date:'2026-12-01',due_date:'2026-12-31',created_at:'2026-12-01'},
    {id:'b',company_id:COMPANY,invoice_number:'SEC-B',client_name:'Beta',amount:240,net_amount:200,vat_amount:40,currency:'GBP',status:'sent',payment_status:'unpaid',invoice_date:'2026-12-02',due_date:'2027-01-01',created_at:'2026-12-02'},
    {id:'c',company_id:OTHER,invoice_number:'SEC-FOREIGN',client_name:'Foreign',amount:999,currency:'GBP',status:'paid',invoice_date:'2026-12-03',created_at:'2026-12-03'}
  ];
  let scoped=false;
  await page.route('**/rest/v1/invoices?**',route=>{
    const query=new URL(route.request().url()).searchParams.get('or')??'';
    scoped=query.includes('company_id.eq.'+COMPANY)&&!query.includes(OTHER);
    return route.fulfill({json:scoped?invoices.filter(i=>i.company_id===COMPANY):[]});
  });
  await page.goto('/visual-fixture/workspace-recovery/carrier?screen=finance/statements');
  await expect(page.getByText('SEC-A',{exact:true})).toBeVisible({timeout:30000});
  expect(scoped).toBe(true);
  await expect(page.getByText('SEC-FOREIGN',{exact:true})).toHaveCount(0);
  await page.getByLabel('DATE FILTER').selectOption('due_date');
  await page.getByLabel('FROM',{exact:true}).fill('2027-01-01');
  await page.getByLabel('TO',{exact:true}).fill('2027-01-01');
  await expect(page.getByText('SEC-B',{exact:true})).toBeVisible();
  await expect(page.getByText('SEC-A',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Clear',exact:true}).click();
  await expect(page.getByText('SEC-A',{exact:true})).toBeVisible();
  await expect(page.getByText('SEC-B',{exact:true})).toBeVisible();
  await page.getByLabel('COUNTERPARTY').selectOption('Alpha');
  await expect(page.getByText('SEC-B',{exact:true})).toHaveCount(0);
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Generate',exact:true}).click();
  const file=await pending; const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile((await file.path())!);
  expect(wb.worksheets.map(s=>s.name)).toEqual(['Summary','Statement']);
  const statement=wb.getWorksheet('Statement')!;
  expect(statement.getCell('A5').value).toBe('SEC-A');
  expect(statement.getCell('F5').value).toBe(120);
  expect(statement.rowCount).toBe(5);
  expect(wb.getWorksheet('Summary')!.getCell('B7').value).toBe(120);
});
test('Bulk Booking imports valid XLSX, rejects invalid rows and never creates during validation',async({page})=>{
  await mockWorkspace(page,'carrier');
  let writes=0;
  await page.route('**/api/jobs/create',route=>{writes++;return route.fulfill({status:500,json:{error:'Unexpected write'}})});
  await page.goto('/visual-fixture/workspace-recovery/carrier?screen=bulk-import');
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download XLSX Template'}).click();
  const file=await pending;const wb=new ExcelJS.Workbook();await wb.xlsx.readFile((await file.path())!);
  expect(wb.worksheets.map(s=>s.name)).toEqual(['Instructions','Bookings']);
  const sheet=wb.getWorksheet('Bookings')!;
  sheet.getRow(5).values=['2026-12-30','09:00','Fixture pickup','BB1 1AA','2026-12-30','12:00','Fixture delivery','M1 1AA','Luton Van','Pallets',100,1,'Fixture customer','','SEC-BOOK-1',120,'Yes','No','No','Fixture only'];
  const input=page.locator('input[type=file]');
  await input.setInputFiles({name:'valid.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await wb.xlsx.writeBuffer())});
  await expect(page.getByText('SEC-BOOK-1',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Save 1 Draft Booking(s)'})).toBeEnabled();
  sheet.getCell('B5').value='09:07';
  await input.setInputFiles({name:'invalid.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await wb.xlsx.writeBuffer())});
  await expect(page.getByText(/Correct all 1 invalid row/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Save 0 Draft Booking(s)'})).toBeDisabled();
  await input.setInputFiles({name:'broken.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('not a workbook')});
  await expect(page.getByRole('alert')).toBeVisible();
  expect(writes).toBe(0);
});

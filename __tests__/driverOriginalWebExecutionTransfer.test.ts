import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const read=(file:string)=>readFileSync(file,'utf8').replace(/\r\n/g,'\n');
describe('original Driver web execution, availability, vehicle and invoice presentation',()=>{
 it('conserves the exact protected PWA mobile branch while replacing web-only presentation',()=>{
  const source=read('app/components/workspace/DriverJobExecutionPage.tsx');
  const mobile=source.slice(source.indexOf('  if (mobilePwa) {'),source.indexOf('  if (ownerWeb) {\n  const orderGrid'));
  expect(createHash('sha256').update(mobile).digest('hex')).toBe('20192e2d2bdfe4bb6c4a611f36fbbebf93170531b5645914740ee464cb84646f');
  const web=source.slice(source.indexOf('  if (ownerWeb) {\n  const orderGrid'));
  for(const m of ['<OriginalPageContainer','<OriginalPageHeader','<OriginalPanel','<Tabs','data-hercules-owner-driver-job','data-hercules-company-driver-job','completePod','updateMultiStop','stopExecutionAvailable','OwnerStopSignatureForm'])expect(web).toContain(m);
  for(const m of ['className="driver-detail-grid"','className="driver-detail-item"','className="driver-order-block"','className="driver-row-actions"'])expect(web).not.toContain(m);
 });
 it('keeps real availability presence and vehicle actions inside original source presentation',()=>{
  const live=read('app/driver/availability/live/DriverAvailabilityLiveWorkspace.tsx');
  const fleet=read('app/driver/vehicles/page.tsx');
  for(const m of ['<PageContainer','<PageHeader','<Panel','<Table','<DriverNearbyMap','/api/driver/availability-presence','DRIVER_AVAILABILITY_PRESENCE_CHANGED','setPrivateGroupId','matchesAvailabilityFilters'])expect(live).toContain(m);
  for(const m of ['driver-live-availability.css','<DriverWorkspaceShell','<OperationalRegisterHeader'])expect(live).not.toContain(m);
  for(const m of ['<PageContainer','<PageHeader','<Panel','<Table','canManageVehicles','canonicalVehicleId','startEdit(vehicle)','deactivate(vehicle.id)'])expect(fleet).toContain(m);
  expect(fleet).not.toContain('<VehicleRegisterShell');
 });
 it('keeps invoice ledger and draft preview separate from send/payment/adjustment contracts',()=>{
  const detail=read('app/driver/finance/invoices/[id]/page.tsx'),edit=read('app/driver/finance/invoices/[id]/edit/page.tsx');
  for(const m of ['<PageContainer','<PageHeader','<Panel','financeOperator','handleCreateAdjustment','handleRecordPayment','handleOpenDispute','DriverInvoiceEmailPanel'])expect(detail).toContain(m);
  for(const m of ['<PageContainer','<PageHeader','<Panel','saveDraft','openPreview(false)','openPreview(true)','disabled={!editable||marketplace}',"method: 'PATCH'",'/preview'])expect(edit).toContain(m);
  expect(edit).not.toContain('<DriverWorkspaceShell');
  expect(detail).not.toContain('<DriverWorkspaceShell');
 });
});

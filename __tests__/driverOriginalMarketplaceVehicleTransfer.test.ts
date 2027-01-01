import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read=(file:string)=>readFileSync(file,'utf8');
describe('original marketplace and vehicle continuation',()=>{
 it('preserves pre-award public search and exact quote controls',()=>{
  const s=read('app/driver/loads/search/page.tsx');
  for(const m of ['<PageContainer','<PageHeader','<NativeSelect','<DriverMarketplaceRadarMap','<MarketplaceQuoteModal','submitQuote(payload)','toggleExpandAll','Pre-award privacy'])expect(s).toContain(m);
  expect(s).not.toContain('driver-load-search-board');
 });
 it('preserves won work agreed-rate verification and assignment gates',()=>{
  const s=read('app/driver/won-work/page.tsx');
  for(const m of ['<PageContainer','<PageHeader','<PendingBookingOffers','canOpenExecution','commercialRatePartial','agreedRateAmount','workspaceJobOperationalLabel'])expect(s).toContain(m);
  expect(s).not.toContain('<DriverWorkspaceShell');
 });
 it('keeps real vehicle management and readiness gates',()=>{
  const register=read('app/driver/drivers-vehicles/page.tsx'),shell=read('app/components/workspace/VehicleRegisterShell.tsx'),recovery=read('app/components/workspace/VehicleReadinessRecovery.tsx');
  for(const m of ['<Table','canManageVehicles','canManageDrivers','canonicalVehicleId','/api/driver/vehicles'])expect(register).toContain(m);
  expect(shell).toContain('<PageContainer');expect(shell).toContain('<PageHeader');expect(shell).not.toContain('carrier-register-page');
  for(const m of ['<Table','snapshot.canManageAssignment','assign(v.id,','WORKSPACE_READINESS_CHANGED','Pending verification','fileInput.current?.focus'])expect(recovery).toContain(m);
 });
});

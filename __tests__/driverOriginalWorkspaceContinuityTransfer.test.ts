import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read=(file:string)=>readFileSync(file,'utf8');
describe('Original Driver workspace continuation preserves scoped operations',()=>{
  it('keeps Owner posted loads private and scoped in original page and register',()=>{
    const s=read('app/driver/posted-loads/page.tsx');
    for(const m of ['<OwnedLoadsRegister role="driver"','/api/driver/posted-loads','job.company_id===companyId&&job.created_by===user.id','readRouteAuthHeader','resolveActiveCompanyId',".in('id',ids)",".neq('bidder_user_id',user.id)",'Private draft saved'])expect(s).toContain(m);
    const shared=read('app/components/workspace/hercules/original/routes/_app/loads.tsx');
    for(const marker of ['<PageContainer','<PageHeader','<KpiCard','<DataTable','<LoadDetailSheet','pageSize={12}','<DialogContent'])expect(shared).toContain(marker);
    expect(s).not.toContain('<article');
    expect(shared).not.toContain('<details');
    expect(s).not.toContain('<DriverWorkspaceShell');
  });
  it('keeps nearby map and return journey mutation controls without incompatible page shells',()=>{
    const nearby=read('app/driver/nearby/page.tsx'),returns=read('app/driver/returns/page.tsx');
    for(const m of ['<PageContainer','<PageHeader','<Panel','<Table','<DriverNearbyMap','matchesAvailabilityFilters','user?.canCommercialBid === true','allowAvailabilityVisibility'])expect(nearby).toContain(m);
    for(const m of ['<PageContainer','<Panel','<ReturnJourneyMap','publishJourney','cancelJourney','saveFuturePosition','toggleExpandAll','allVisibleExpanded','readRouteAuthHeader'])expect(returns).toContain(m);
    expect(nearby).not.toContain('driver-live-availability-prototype');
    expect(returns).not.toContain('driver-returns-prototype');
  });
  it('preserves existing account navigation and owner-only contract access',()=>{
    const nav=read('app/driver/_components/AccountSectionNav.tsx'),settings=read('app/driver/_components/OwnerDriverSettingsSectionShell.tsx');
    expect(nav).toContain('canSeeContractualHistory');expect(nav).toContain('aria-current');expect(nav).not.toContain('driver-account-section-nav');
    expect(settings).toContain("resolveWorkspaceRole(user) !== 'owner_driver'");expect(settings).toContain('aria-current');expect(settings).not.toContain('xdrive-owner-settings-v9.css');
    expect(read('app/driver/event-log/page.tsx')).toContain('driverCompact={isOwnerDriver}');
  });
});

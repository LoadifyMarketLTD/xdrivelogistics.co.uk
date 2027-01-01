import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync(path.join(process.cwd(), 'app/admin/live-availability/page.tsx'), 'utf8');

describe('CX-close Live Availability composition', () => {
  it('uses actual Original panels, filter controls and an independently selectable weekly/live view', () => {
    expect(source).toContain('<HerculesPanel');
    expect(source).toContain('<TableToolbar');
    expect(source).toContain('<OriginalDataTable');
    expect(source).toContain('<CompanyAvailability');
    expect(source).not.toContain('<OperationalPageLayout');
    expect(source).not.toContain('<OperationalFilters');
    const availability = fs.readFileSync(path.join(process.cwd(),'app/components/workspace/hercules/company-availability.tsx'),'utf8');
    expect(availability).toContain("aria-pressed={view==='week'}");
    expect(availability).toContain("aria-pressed={view==='live'}");
    expect(availability).toContain('Weekly availability');
    expect(availability).toContain('Live and Exchange search');
    expect(availability).toContain('liveView');
  });

  it('keeps real location, radius, capacity, region and group filters and saved defaults', () => {
    for(const label of ['Add Future Position','Location','Radius','Availability status','Member, driver, vehicle','Vehicle size','Body type','My Sub-contractors','Private groups','UK &amp; Euro','Euro','Use vehicle dropdown','Manage groups']) expect(source).toContain(label);
    expect(source).toContain('aria-label="Minimum vehicle size"');
    expect(source).toContain('aria-label="Maximum vehicle size"');
    expect(source).toContain('checked={saveAsDefault}');
    expect(source).toContain('onClick={clearFilters}');
    expect(source).toContain('onSubmit={e=>{e.preventDefault();apply()}}');
    expect(source).toContain('privateGroups.groups.filter(g=>g.allowAvailabilityVisibility)');
    expect(source).toContain('disabled={!privateGroups.canManage}');
  });

  it('keeps the Original audience filters above the map with role-scoped data ready fences', () => {
    for(const item of ["{value:'all',label:'All'}","{value:'live',label:'Drivers & subcontractors'}","{value:'nearby',label:'Other drivers'"])expect(source).toContain(item);
    expect(source).toContain('onChange={setTab}');
    expect(source).toContain('search={search} onSearch={setSearch}');
    expect(source).toContain('nearbyLoadedCompany===user.companyId');
    for(const item of ['...(ready?livePoints:[])','...(exchangeReady?nearbyPoints:[])','...(ready?fleetTableRows:[])','...(exchangeReady?nearbyTableRows:[])'])expect(source).toContain(item);
    const tabs=source.indexOf('<TableToolbar');
    const map=source.indexOf('<FleetPositionMap',tabs);
    expect(tabs).toBeGreaterThan(0);expect(map).toBeGreaterThan(tabs);
  });

  it('keeps the map above the complete Original register, without fixed legacy geometry', () => {
    const map=source.indexOf('<FleetPositionMap');
    const register=source.indexOf('<OriginalDataTable',map);
    expect(map).toBeGreaterThan(0);expect(register).toBeGreaterThan(map);
    expect(source.slice(register)).toContain('columns={["Member (ID)","Phone","Vehicle size","Current location","Home location","Location received","Journeys","Action"]');
    expect(source).toContain('rowKey={row=>row.id}');
    expect(source).not.toContain('<TwoColumn');
  });

  it('supports CX-style saved availability defaults without inventing server preferences', () => {
    expect(source).toContain('LIVE_AVAILABILITY_DEFAULTS_KEY');
    expect(source).toContain('window.localStorage.setItem');
    expect(source).toContain('loadDefaults();');
    expect(source).toContain('Clear');
    expect(source).not.toContain('>Load Default<');
  });

  it('preserves privacy-scoped Exchange discovery and postcode area lookup', () => {
    expect(source).toContain('/api/availability/nearby');
    expect(source).toContain("position.scope === 'exchange'");
    expect(source).toContain('/api/location/postcode-area');
    expect(source).toContain('{nearbyPostcodeArea&&<small>{nearbyPostcodeArea}</small>}');
    expect(source).toContain("position.scope === 'exchange'");
    expect(source).toContain("position.scope === 'fleet'");
    expect(source).toContain("fetch('/api/availability/nearby?scope=fleet'");
  });

  it('supports direct booking from an available Exchange member without publishing to the open board first', () => {
    expect(source).toContain('Book Direct');
    expect(source).toContain('/admin/post-load?directCarrier=');
  });

  it('does not introduce Super Admin coupling', () => {
    expect(source).not.toContain('/super-admin');
  });
});

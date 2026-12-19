import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import CompanyAvailability from '../app/components/workspace/hercules/company-availability';
import {currentAvailability,declaredOnDay,weekDays} from '../app/components/workspace/hercules/company-availability-model';
import type {WorkspaceDriver} from '../app/components/workspace/useCompanyWorkspaceData';
const driver:WorkspaceDriver={id:'one',display_name:'Verified Driver',status:'active',availability_status:'available',future_position:'Preston',future_position_date:'2026-12-14T09:00:00Z',future_position_until:'2026-12-16T00:00:00Z'};
describe('Company Admin source availability register',()=>{
 it('uses a Monday-based London week and handles summer timezone crossing',()=>{expect(weekDays(Date.parse('2026-12-13T23:00:00Z'))[0]).toBe('2026-12-07');expect(weekDays(Date.parse('2026-07-05T23:30:00Z'))[0]).toBe('2026-07-06')});
 it('only marks days intersecting a verified published interval',()=>{expect(declaredOnDay(driver,'2026-12-14')).toBe(true);expect(declaredOnDay(driver,'2026-12-15')).toBe(true);expect(declaredOnDay(driver,'2026-12-16')).toBe(false);expect(declaredOnDay({...driver,future_position_until:null},'2026-12-14')).toBe(false);expect(declaredOnDay({...driver,future_position:''},'2026-12-14')).toBe(false);expect(declaredOnDay({...driver,future_position_date:'bad'},'2026-12-14')).toBe(false)});
 it('never maps unknown presence to available or offline',()=>{expect(currentAvailability({...driver,availability_status:null})).toBe('unknown');expect(currentAvailability({...driver,availability_status:'bogus'})).toBe('unknown');expect(currentAvailability({...driver,availability_status:'busy'})).toBe('busy')});
 it('renders the source weekly register, and preserves a separate live search view',()=>{const html=renderToStaticMarkup(<CompanyAvailability drivers={[driver]} ready loading={false} error="" refresh={()=>{}} liveView={<p>Exchange search</p>}/>);expect(html).toContain('Verified Driver');expect(html).toContain('Weekly availability');expect(html).toContain('Live and Exchange search');expect(html).toContain('Manage declarations');expect(html).not.toContain('Toggle Verified Driver availability');expect(html).not.toContain('Search Panel');expect(html).not.toContain('Exchange search</p>')});
 it('withholds records and unknown metrics when dataset is unavailable',()=>{const html=renderToStaticMarkup(<CompanyAvailability drivers={[driver]} ready={false} loading={false} error="Unavailable" refresh={()=>{}} liveView={null}/>);expect(html).not.toContain('Verified Driver');expect(html).toContain('Driver records unavailable.');expect(html).toContain('Unavailable')});
});

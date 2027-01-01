import { describe, expect, it } from 'vitest';
import { getProtectedRouteRequirement, isCapabilityAllowedForPath, type RouteAccessContext } from '../lib/roleCapabilities';
import { WORKSPACE_DEFINITIONS } from '../lib/workspaceRole';
import {
  composeCarrierPrimaryNav,
  composeFleetPrimaryNav,
  composeDispatcherPrimaryNav,
  composeCustomerPrimaryNav,
  composeBrokerPrimaryNav,
  composeDriverPrimaryNav,
} from '../app/components/workspace/useWorkspaceBinding';

const hrefs = (groups: Array<{items:Array<{href:string}>}>) => groups.flatMap(group => group.items.map(item => item.href));

describe('Directory seven-workspace access contract', () => {
  it('allows the shared admin Directory route for carrier, fleet manager and dispatcher without marketplace capability', () => {
    const requirement = getProtectedRouteRequirement('/admin/marketplace/directory');
    expect(requirement?.prefix).toBe('/admin/marketplace/directory');
    expect(requirement?.roles).toContain('carrier_admin');
    expect(requirement?.roles).toContain('fleet_manager');
    expect(requirement?.roles).toContain('dispatcher');
    expect(requirement?.anyOf).toBeUndefined();
  });

  it('preserves the current Driver Directory authorization boundary', () => {
    // The historical navigation contract conflicted with the active commercial
    // route guard and roleCapabilities.test. Replacement must not grant access.
    const requirement = getProtectedRouteRequirement('/driver/directory');
    expect(requirement?.roles).toEqual(['driver', 'owner_driver']);
    const employed:RouteAccessContext={workspaceRole:'driver',driverId:'fixture-driver',driverStatus:'active',appAccess:true,accountStatus:'active',companyStatus:'active',canCommercialBid:false};
    expect(isCapabilityAllowedForPath('/driver/directory','driver',employed)).toBe(false);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',{...employed,canCommercialBid:true})).toBe(true);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',{...employed,workspaceRole:'owner_driver',canCommercialBid:true})).toBe(true);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',{...employed,canCommercialBid:true,appAccess:false})).toBe(false);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',{...employed,driverId:null,canCommercialBid:true})).toBe(false);
  });

  it('surfaces Directory in the primary nav for all seven operational workspace personas', () => {
    expect(hrefs(composeCarrierPrimaryNav(WORKSPACE_DEFINITIONS.carrier_admin.nav))).toContain('/admin/marketplace/directory');
    expect(hrefs(composeFleetPrimaryNav(WORKSPACE_DEFINITIONS.fleet_manager.nav))).toContain('/admin/marketplace/directory');
    expect(hrefs(composeDispatcherPrimaryNav(WORKSPACE_DEFINITIONS.dispatcher.nav))).toContain('/admin/marketplace/directory');
    expect(hrefs(composeBrokerPrimaryNav(WORKSPACE_DEFINITIONS.broker.nav))).toContain('/broker/carrier-network/directory');
    expect(hrefs(composeCustomerPrimaryNav(WORKSPACE_DEFINITIONS.customer.nav))).toContain('/customer/network/directory');
    expect(hrefs(composeDriverPrimaryNav(WORKSPACE_DEFINITIONS.owner_driver.nav, true))).toContain('/driver/directory');
    expect(hrefs(composeDriverPrimaryNav(WORKSPACE_DEFINITIONS.driver.nav, false))).toContain('/driver/directory');
  });
});

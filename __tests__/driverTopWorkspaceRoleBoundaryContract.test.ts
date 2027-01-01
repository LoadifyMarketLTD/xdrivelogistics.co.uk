import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCapabilityAllowedForPath, type RouteAccessContext } from '../lib/roleCapabilities';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Driver top workspace role boundary', () => {
  const shell = read('app/components/workspace/useWorkspaceBinding.ts');
  const roles = read('lib/workspaceRole.ts');

  it('keeps owner-only business controls out of the employed Driver primary navigation', () => {
    expect(shell).toContain('const accessibleBase = filterWorkspaceNavByAccess(base, role, user);');
    expect(shell).toContain("if (role === 'owner_driver') return composeDriverPrimaryNav(accessibleBase, true);");
    expect(shell).toContain("if (role === 'driver') return composeDriverPrimaryNav(accessibleBase, false);");
    expect(shell).toContain("const showOwnerDriverPostLoadAction = role === 'owner_driver' && canOpenTopBarPath('/driver/post-load');");
    for (const label of ['Invoices','Company Profile','Drivers & Staff','Settings','Membership & Billing']) {
      expect(roles).toContain(`label: '${label}'`);
    }
  });

  it('shows Book Direct only to carrier roles, Owner Driver or explicitly authorised Driver', () => {
    expect(shell).toContain("role === 'owner_driver' ||");
    expect(shell).toContain("(role === 'driver' && user?.canCommercialBid === true)");
    expect(shell).toContain("'/driver/directory'");
    expect(shell).toContain('BOOK DIRECT');
  });

  it('requires the exact existing route authorization for owner commercial and notification chrome', () => {
    expect(shell).toContain('const showBookDirectAction = bookDirectRoleEligible && canOpenTopBarPath(bookDirectHref);');
    expect(shell).toContain('const notificationsHref = canOpenTopBarPath(notificationsRoute) ? notificationsRoute : undefined;');
    expect(shell).toContain('herculesMessageItem && canOpenTopBarPath(herculesMessageItem.href)');
    expect(shell).toContain("workspaceRoleReady && Boolean(user) && isCapabilityAllowedForPath(href");
    const activeOwner:RouteAccessContext={workspaceRole:'owner_driver',driverId:'synthetic-driver',canCommercialBid:true,appAccess:true,accountStatus:'active',companyStatus:'active',driverStatus:'active'};
    for(const path of ['/driver/post-load','/driver/directory','/driver/notifications','/driver/messages']){
      expect(isCapabilityAllowedForPath(path,'driver',activeOwner)).toBe(true);
      expect(isCapabilityAllowedForPath(path,'driver',{...activeOwner,driverId:null})).toBe(false);
      expect(isCapabilityAllowedForPath(path,'driver',{...activeOwner,appAccess:false})).toBe(false);
      expect(isCapabilityAllowedForPath(path,'driver',{...activeOwner,driverStatus:'inactive'})).toBe(false);
    }
    const employed:RouteAccessContext={...activeOwner,workspaceRole:'driver',canCommercialBid:false};
    expect(isCapabilityAllowedForPath('/driver/post-load','driver',employed)).toBe(false);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',employed)).toBe(false);
    expect(isCapabilityAllowedForPath('/driver/notifications','driver',employed)).toBe(true);
    expect(isCapabilityAllowedForPath('/driver/directory','driver',{...employed,canCommercialBid:true})).toBe(true);
  });

  it('gives an employed Driver profile, vehicle, documents, notifications, security and audit links', () => {
    for (const fragment of [
      "{ id: 'profile', label: 'Account', href: '/driver/profile'",
      "{ id: 'vehicle', label: 'Vehicle', href: '/driver/vehicles'",
      "{ id: 'documents', label: 'Documents', href: '/driver/documents'",
      "{ id: 'notifications', label: 'Notifications', href: '/driver/notifications'",
      "{ id: 'security', label: 'Security', href: '/driver/change-password'",
      "{ id: 'event-log', label: 'Event Log', href: '/driver/event-log'",
    ]) expect(roles).toContain(fragment);
  });
});

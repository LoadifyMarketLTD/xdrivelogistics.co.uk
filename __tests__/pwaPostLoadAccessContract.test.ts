import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isCapabilityAllowedForPath } from '../lib/roleCapabilities';
import type { AppUserRole } from '../lib/authRole';

describe('PWA Post Load uses the canonical owner form',()=>{
  const route='/driver-pwa-fresh/post-load';
  const ctx={workspaceRole:'owner_driver' as const,driverId:'driver-test',appAccess:true,accountStatus:'active',companyStatus:'active',driverStatus:'active',membershipRole:'owner'};
  it('allows an active owner driver and denies execution-only or suspended identities',()=>{
    expect(isCapabilityAllowedForPath(route,'driver',ctx)).toBe(true);
    expect(isCapabilityAllowedForPath(route,'driver',{...ctx,workspaceRole:'driver',membershipRole:'member'})).toBe(false);
    expect(isCapabilityAllowedForPath(route,'driver',{...ctx,companyStatus:'suspended'})).toBe(false);
    expect(isCapabilityAllowedForPath(route,'driver',{...ctx,appAccess:false})).toBe(false);
    expect(isCapabilityAllowedForPath(route,'driver',{...ctx,driverId:null})).toBe(false);
    for(const role of ['customer','broker','company_admin'] as AppUserRole[]) {
      expect(isCapabilityAllowedForPath(route,role,{})).toBe(false);
    }
  });
  it('reuses canonical form and has owner-only navigation',()=>{
    expect(readFileSync('app/driver-pwa-fresh/post-load/page.tsx','utf8')).toContain('<LoadPostingForm mode="owner" />');
    const bookings=readFileSync('app/driver-pwa-fresh/bookings/page.tsx','utf8');
    expect(bookings).toContain("user && resolveWorkspaceRole(user) === 'owner_driver'");
    expect(bookings).toContain('href="/driver-pwa-fresh/post-load"');
  });
  it('protects every role from duplicate submissions',()=>{
    const form=readFileSync('app/components/workspace/LoadPostingForm.tsx','utf8');
    expect(form).toContain('if(submittingRef.current||submitted)return;');
    expect(form).toContain('submittingRef.current=true;');
    expect(form).toContain('completedSubmission=true;setSubmitted(true);');
    expect(form).toContain('if(!completedSubmission)submittingRef.current=false;');
  });
});

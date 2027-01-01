import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasWorkspaceCapability, type WorkspaceRole } from '../lib/workspaceRole';
import { getProtectedRouteRequirement } from '../lib/roleCapabilities';

const root = process.cwd();
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

const form = read('app/components/workspace/LoadPostingForm.tsx');
const wrapper = read('app/components/workspace/hercules/post-load.tsx');
const shell = read('app/components/workspace/useWorkspaceBinding.ts');
const createApi = read('app/api/jobs/create/route.ts');

const postingSurfaces = [
  { role: 'platform_owner' as WorkspaceRole, route: '/admin/post-load', page: 'app/admin/post-load/page.tsx' },
  { role: 'company_owner' as WorkspaceRole, route: '/admin/post-load', page: 'app/admin/post-load/page.tsx' },
  { role: 'company_admin' as WorkspaceRole, route: '/admin/post-load', page: 'app/admin/post-load/page.tsx' },
  { role: 'carrier_admin' as WorkspaceRole, route: '/admin/post-load', page: 'app/admin/post-load/page.tsx' },
  { role: 'dispatcher' as WorkspaceRole, route: '/admin/post-load', page: 'app/admin/post-load/page.tsx' },
  { role: 'broker' as WorkspaceRole, route: '/broker/post-load', page: 'app/broker/post-load/page.tsx' },
  { role: 'customer' as WorkspaceRole, route: '/customer/post-load', page: 'app/customer/post-load/page.tsx' },
  { role: 'owner_driver' as WorkspaceRole, route: '/driver/post-load', page: 'app/driver/post-load/page.tsx' },
];

describe('Post Load workspace width and access contract', () => {
  it('mounts the actual Original Post Load form inside the original 4179 responsive dialog', () => {
    expect(wrapper).toContain('original/components/ui/dialog');
    expect(wrapper).toContain('original/components/ui/field');
    expect(wrapper).toContain('<DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"');
    expect(wrapper).not.toContain('<PageContainer>');
    expect(wrapper).toContain('data-hercules-post-load');
    expect(form).toContain('<FieldGroup ref={postingFormRef} className={postingDialog?');
    expect(form).toContain('hercules-original-surface flex min-w-0 flex-col gap-4');
    expect(form).toContain('data-testid="hercules-post-load-form"');
    const fieldGroup=read('app/components/workspace/hercules/original/components/ui/field.tsx');
    expect(fieldGroup).toContain('flex w-full flex-col');
    expect(fieldGroup).toContain('{...props}');
    const web=form.slice(form.indexOf('// Authenticated Hercules 4179 view'),form.indexOf('// Independent Fresh PWA visual primitives'));
    expect(web).not.toMatch(/style=\{/);
    expect(form).toContain('<DialogFooter');
    expect(form).toContain('<form noValidate');
    expect(fs.existsSync(path.join(root,'app/components/workspace/load-posting-exchange.css'))).toBe(false);
  });

  it('focuses only the first enabled invalid control inside the currently mounted shared form',()=>{
    expect(form).toContain('const postingFormRef = useRef<HTMLDivElement | null>(null)');
    expect(form).toContain('ref={postingFormRef}');
    expect(form).toContain('postingFormRef.current?.querySelector<HTMLElement>');
    expect(form).toContain('[aria-invalid="true"]:not(:disabled)');
    expect(form).toContain('field?.focus()');
    expect(form).toContain("field?.scrollIntoView({ behavior: 'smooth', block: 'center' })");
    expect(form).not.toContain('.xdrive-post-load-form [aria-invalid');
  });

  it.each(postingSurfaces)('$role has a real Post Load page at $route', ({ page, route }) => {
    expect(fs.existsSync(path.join(root, page)), page).toBe(true);
    expect(getProtectedRouteRequirement(route), route).not.toBeNull();
  });

  it.each(postingSurfaces.filter(({ role }) => role !== 'owner_driver'))(
    '$role exposes loads.create consistently with its posting surface',
    ({ role }) => {
      expect(hasWorkspaceCapability(role, 'loads.create')).toBe(true);
    },
  );

  it('keeps Owner Driver posting explicitly role-scoped while using the shared form', () => {
    expect(read('app/driver/post-load/page.tsx')).toContain('<LoadPostingForm mode="owner" />');
    expect(getProtectedRouteRequirement('/driver/post-load')?.roles).toContain('owner_driver');
  });

  it('keeps Customer, Broker and Admin shells on the same shared LoadPostingForm', () => {
    const admin = read('app/admin/post-load/page.tsx');
    expect(admin).toContain('<HerculesPostLoad><LoadPostingForm');
    expect(admin).toContain('mode="admin"');
    expect(admin).toContain("key={(user?.id??'unknown')+':'+(user?.companyId??'unknown')}");
    expect(read('app/broker/post-load/page.tsx')).toContain('<LoadPostingForm mode="broker" />');
    expect(read('app/customer/CustomerWorkspaceModules.tsx')).toContain('<LoadPostingForm mode="customer"/>');
  });

  it('routes dispatcher and platform/company carrier roles to the admin Post Load surface', () => {
    expect(shell).toContain('showCarrierPostLoadAction');
    expect(shell).toContain("role === 'dispatcher' || role === 'platform_owner'");
    expect(shell).toContain("const postLoadHref = CARRIER_NAV_ROLES.has(role) ? '/admin/post-load' : '/driver/post-load';");
    expect(shell).toContain("const postLoadTargetHref = showAdminStaffPostLoadAction ? '/admin/post-load' : postLoadHref;");
    expect(shell).toContain("label: 'POST LOAD', href: postLoadTargetHref");
    expect(shell).toContain('onNavigate: (href: string) => router.push(href)');
    expect(read('app/components/workspace/hercules/original/components/console/top-bar.tsx')).toContain('p.onNavigate(action.href)');
  });

  it('matches the server-side company posting membership contract', () => {
    expect(createApi).toContain("['owner', 'admin', 'dispatcher', 'fleet_manager'].includes(membershipRole)");
    expect(createApi).toContain("canPostForCompany = activeRole === 'fleet_manager'");
    expect(createApi).toContain("input.mode === 'broker' && membershipRole === 'member'");
    expect(getProtectedRouteRequirement('/admin/post-load')?.anyOf).toContain('loads.create');
    expect(shell).toContain("isCapabilityAllowedForPath('/admin/post-load'");
  });

  it('does not grant load creation to non-posting operational roles', () => {
    for (const role of ['fleet_manager', 'driver', 'finance', 'compliance', 'viewer'] as WorkspaceRole[]) {
      expect(hasWorkspaceCapability(role, 'loads.create')).toBe(false);
    }
  });
});

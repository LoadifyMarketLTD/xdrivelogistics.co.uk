import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { isCarrierAttentionJob } from '../app/components/workspace/hercules/company-owner-reporting';
import {
  getWorkspaceJobSelect,
  resolveWorkspaceDataQueryPlan,
  type WorkspaceJob,
} from '../app/components/workspace/useCompanyWorkspaceData';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const page = (path: string) => resolve(process.cwd(), 'app', path.replace(/^\//, ''), 'page.tsx');

const carrierJob = (overrides: Partial<WorkspaceJob> = {}): WorkspaceJob => ({
  id: 'job-1',
  company_id: 'customer-company',
  status: 'posted',
  current_status: 'posted',
  pickup_location: 'Blackburn',
  delivery_location: 'Manchester',
  pickup_datetime: '2026-08-16T09:00:00.000Z',
  delivery_datetime: '2026-08-16T11:00:00.000Z',
  vehicle_type: 'luton_van',
  assigned_driver_id: null,
  awarded_carrier_company_id: 'carrier-company',
  delivery_photos: [],
  created_at: '2026-08-15T09:00:00.000Z',
  updated_at: '2026-08-15T09:00:00.000Z',
  ...overrides,
});

describe('carrier dashboard convergence contract', () => {
  it('keeps the carrier control desk independent of execution-only schema columns', () => {
    const carrierSelect = getWorkspaceJobSelect('carrier_operations');

    expect(carrierSelect).toContain('assigned_driver_id');
    expect(carrierSelect).toContain('awarded_carrier_company_id');
    expect(carrierSelect).toContain('assigned_company_id');
    expect(carrierSelect).toContain('delivery_photos');
    expect(carrierSelect).not.toContain('vehicle_id');
    // Public booking/customer references are used by the carrier search; only
    // execution-specific vehicle allocation is excluded from the control desk.
    expect(carrierSelect).toContain('booking_reference');
    expect(source('app/components/workspace/hercules/company-owner-reporting.tsx')).toContain('job.booking_reference');
    expect(carrierSelect).toContain('customer_reference');
    expect(source('app/components/workspace/hercules/company-owner-reporting.tsx')).toContain('job.customer_reference');
  });

  it('preserves persistent vehicle allocation on execution surfaces', () => {
    expect(getWorkspaceJobSelect('fleet')).toContain('vehicle_id');
    expect(getWorkspaceJobSelect('dispatcher')).toContain('vehicle_id');
    expect(getWorkspaceJobSelect('driver')).toContain('vehicle_id');
  });

  it('keeps carrier tracking surfaces location-aware without widening the carrier home query', () => {
    for (const pathname of ['/admin/freight-vision', '/admin/live-availability']) {
      const plan = resolveWorkspaceDataQueryPlan({ pathname, workspaceRole: 'company_admin' });
      expect(plan.surface).toBe('carrier_operations');
      expect(plan.datasets).toEqual(expect.arrayContaining(['jobs', 'drivers', 'vehicles', 'locations']));
      expect(getWorkspaceJobSelect(plan.surface)).not.toContain('vehicle_id');
    }

    const homePlan = resolveWorkspaceDataQueryPlan({ pathname: '/admin', workspaceRole: 'company_admin' });
    expect(homePlan.datasets).not.toContain('locations');
  });

  it('keeps cancelled work out of actionable attention while preserving real blockers', () => {
    expect(isCarrierAttentionJob(carrierJob({
      status: 'cancelled',
      current_status: 'cancelled',
    }))).toBe(false);

    expect(isCarrierAttentionJob(carrierJob({
      status: 'failed',
      current_status: 'delivery_failed',
      assigned_driver_id: 'driver-1',
    }))).toBe(true);

    expect(isCarrierAttentionJob(carrierJob({
      status: 'awarded',
      current_status: 'awarded',
      assigned_driver_id: null,
    }))).toBe(true);

    expect(isCarrierAttentionJob(carrierJob({
      status: 'posted',
      current_status: 'posted',
      assigned_driver_id: 'driver-1',
    }))).toBe(true);
  });

  it('backs every carrier dashboard and shell action with a real route', () => {
    for (const href of [
      '/admin/marketplace',
      '/admin/diary',
      '/admin/jobs',
      '/admin/fleet',
      '/admin/fleet/positions',
      '/admin/live-availability',
      '/admin/fleet/resources',
      '/admin/fleet/vehicles',
      '/admin/fleet/compliance',
      '/admin/fleet/assignments',
      '/admin/fleet/active-jobs',
      '/admin/freight-vision',
      '/admin/invoices',
      '/admin/action-centre',
      '/admin/notifications',
    ]) {
      expect(existsSync(page(href)), `${href} has no page.tsx`).toBe(true);
    }
    expect(existsSync(page('/admin/jobs/[id]'))).toBe(true);
  });

  it('keeps carrier commercial links, award truth, and lifecycle labels canonical', () => {
    const carrier = source('app/components/workspace/hercules/company-owner-reporting.tsx');
    const shell = source('app/components/workspace/useWorkspaceBinding.ts');

    expect(carrier).toContain('isCompanyExecutionJob(job, data.companyId)');
    expect(carrier).toContain("const awardedJobIds = new Set(carrierExecutionJobs.map((job) => job.id));");
    expect(carrier).toContain("normalise(bid.status) === 'accepted' && awardedJobIds.has(bid.job_id)");
    expect(carrier).toContain("metricValue(data, ['bids', 'jobs', 'invoices']");
    expect(carrier).toContain("router.push('/admin/marketplace/directory')");
    expect(shell).toContain("['carrier-loads', 'Loads', '/admin/marketplace']");
    expect(shell).toContain("['carrier-live-availability', 'Live Availability', '/admin/live-availability']");
    expect(carrier).not.toContain("['submitted', 'pending']");
    expect(carrier).toContain("normalise(bid.status) === 'submitted'");
    expect(carrier).toContain("router.push('/admin/fleet/assignments')");
    expect(carrier).toContain('workspaceJobPresentationStatus(job)');
    expect(carrier).toContain('workspaceJobOperationalLabel(job)');
    expect(carrier).not.toContain('vehicle planning remains advisory');
  });

  it('keeps carrier receivables supplier-scoped instead of counting buyer invoices', () => {
    const carrier = source('app/components/workspace/hercules/company-owner-reporting.tsx');

    expect(carrier).toContain('if (invoice.supplier_company_id) return invoice.supplier_company_id === data.companyId;');
    expect(carrier).toContain('invoice.buyer_company_id !== data.companyId');
    expect(carrier).toContain('invoice.company_id === data.companyId');
    expect(carrier).not.toContain('data.invoices.filter((invoice) => invoice.company_id === data.companyId);');
  });

  it('uses canonical invoice lifecycle rules for carrier overdue receivables', () => {
    const carrier = source('app/components/workspace/hercules/company-owner-reporting.tsx');

    expect(carrier).toContain('toCanonicalInvoiceDisplayStatus(');
    expect(carrier).toContain("=== 'Overdue'");
    expect(carrier).not.toContain('new Date(invoice.due_date).getTime() < Date.now()');
  });

  it('keeps expired documents visible in carrier readiness alerts', () => {
    const carrier = source('app/components/workspace/hercules/company-owner-reporting.tsx');

    expect(carrier).toContain('return days !== null && days <= 30;');
    expect(carrier).not.toContain('days >= 0 && days <= 30');
  });

  it('keeps the carrier shell compact while preserving secondary actions under More', () => {
    const shell = source('app/components/workspace/useWorkspaceBinding.ts');

    expect(shell).toContain("base.find((group) => group.id === 'carrier-fleet')");
    expect(shell).toContain("id: 'carrier-freight-vision'");
    expect(shell).toContain("id: 'action-centre', label: 'Action Centre', href: '/admin/action-centre'");
    const workspace = source('app/components/workspace/hercules/workspace-shell.tsx');
    expect(workspace).toContain('data-workspace-role={p.role}');
    expect(workspace).toContain('herculesAuthorizedActiveHref');
    expect(shell).toContain("const postLoadHref = CARRIER_NAV_ROLES.has(role) ? '/admin/post-load' : '/driver/post-load';");
    expect(shell).toContain('showCarrierPostLoadAction');
    expect(workspace).toContain('<AppSidebar groups={nav}');
    expect(shell).not.toContain("import SharedContextControls from './SharedContextControls';");
    expect(shell).not.toContain('showWorkspaceContext');
    expect(shell).not.toContain('carrierBookDirectHref');
    expect(shell).not.toContain('title="Choose a carrier from Directory and send a Direct Booking"');
  });

  it('uses original Hercules geometry without removed CX rules', () => {
    const workspace = source('app/components/workspace/hercules/workspace-shell.tsx');
    const sidebar = source('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
    const pageContainer = source('app/components/workspace/hercules/original/components/page-container.tsx');
    const panel = source('app/components/workspace/hercules/original/components/panel.tsx');
    expect(workspace).toContain('<SidebarProvider');
    expect(workspace).toContain('<SidebarInset');
    expect(sidebar).toContain('data-hercules-workspace-identity');
    expect(pageContainer).toContain('max-w-[1600px]');
    expect(pageContainer).toContain('md:px-8');
    expect(panel).toContain('rounded-xl border bg-card');
    expect(existsSync(resolve(process.cwd(),'app/components/workspace/top-workspace-shell.css'))).toBe(false);
  });

});

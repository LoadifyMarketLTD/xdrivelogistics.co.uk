import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('cross-workspace dashboard consistency', () => {
  const stage = read('lib/jobs/workspaceJobStage.ts');
  const customer = read('app/customer/CustomerDashboardHome.tsx');
  const tracking = read('app/customer/CustomerOperationalPages.tsx');
  const sheet = read('app/components/workspace/CompanyJobSheetPanel.tsx');
  const sheetApi = read('app/api/workspace/jobs/[jobId]/sheet/route.ts');
  const surfaces = [
    read('app/broker/BrokerDashboardHome.tsx'),
    read('app/components/workspace/hercules/company-owner-reporting.tsx'),
    read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx'),
    read('app/components/workspace/ViewerDashboardHome.tsx'),
    read('app/components/workspace/FleetControlDashboardHome.tsx'),
    read('app/components/workspace/ComplianceControlDashboardHome.tsx'),
    read('app/customer/diary/page.tsx'),
    read('app/components/workspace/OperationsDiaryPage.tsx'),
  ];

  it('uses one business-facing operational status vocabulary', () => {
    expect(stage).toContain('export function workspaceJobOperationalLabel');
    expect(stage).toContain("case 'on_my_way': return 'On My Way to Collection'");
    expect(stage).toContain("case 'in_transit': return 'On My Way to Delivery'");
    expect(stage).toContain("case 'quoted': return 'Quotes Received'");
    for (const surface of surfaces) expect(surface).toContain('workspaceJobOperationalLabel');
  });

  it('keeps carrier and Fleet execution scope aligned with awarded and internally assigned company truth', () => {
    const workspaceData = read('app/components/workspace/useCompanyWorkspaceData.ts');
    const carrier = read('app/components/workspace/hercules/company-owner-reporting.tsx');
    const fleet = read('app/components/workspace/FleetControlDashboardHome.tsx');
    const assignments = read('app/admin/fleet/assignments/page.tsx');
    const activeJobs = read('app/admin/fleet/active-jobs/FleetActiveJobsPage.tsx');
    expect(stage).toContain('export function isCompanyExecutionJob');
    expect(workspaceData).toContain('assigned_company_id?: string | null');
    expect(workspaceData).toContain('assigned_company_id.eq.${companyId}');
    for (const source of [carrier, fleet, assignments, activeJobs]) {
      expect(source).toContain('isCompanyExecutionJob(job, data.companyId)');
    }
  });

  it('keeps Fleet assignment eligibility on canonical lifecycle truth', () => {
    const assignments = read('app/admin/fleet/assignments/page.tsx');
    expect(assignments).toContain("fleetQueueStage(job) === 'unallocated'");
    expect(assignments).not.toContain("['posted', 'awarded'].includes(job.status)");
  });
  it('does not render duplicate Track', () => {
    // Track is primary only while moving; the secondary Track button is limited to booked, unstarted work.
    expect(customer).toContain('(stage==="allocated"||stage==="awarded")&&!pendingOffer?<Button');
    expect(customer).not.toMatch(/stage\s*===\s*["']in_progress["']\s*\|\|\s*stage\s*===\s*["']allocated["']/);
  });

  it('separates tracking state from transport lifecycle and names expand actions clearly', () => {
    expect(tracking).toContain('const trackingState = delayed');
    expect(tracking).toContain('tone="success">Live ETA</OriginalStatusBadge>');
    expect(tracking).toContain('tone="warning">Awaiting live position</OriginalStatusBadge>');
    expect(read('app/components/workspace/hercules/original/routes/_app/tracking.tsx')).toContain('aria-expanded={selected===j.id}');
    expect(tracking).toContain('>Close booking</Button>');
    expect(tracking).toContain('actionLabel="Open full booking"');
  });

  it('separates agreement state, transport state and role-safe commercial pricing', () => {
    expect(sheetApi).toContain('agreementStatus: commercialAwardVisible ? text(agreement.agreement_status) : null');
    expect(sheet).toContain('label="Transport status"');
    expect(sheet).toContain('label="Agreement status"');
    expect(sheet).not.toContain('Lifecycle:');
    expect(sheet).toContain('label="Agreement reference"');
    expect(sheet).toContain('label="Agreed transport price"');
    expect(sheet).not.toContain('label="Contract status"');
    expect(sheet).not.toContain('label="Agreement ID"');
    expect(sheet).not.toContain('Snapshot ${sheet.commercial.contractSnapshotHash');
    expect(sheet).toContain('sheet.commercial.paymentDueDays > 0');
  });

  it('keeps shared workspace navigation free of mojibake and unstable glyphs', () => {
    const shell = read('app/components/workspace/useWorkspaceBinding.ts');
    expect(shell).not.toContain('\uFFFD');
    expect(shell).not.toContain('\u00e2');
    expect(shell).not.toContain('\u00c3');
    const iconValues = [...shell.matchAll(/icon: '([^']*)'/g)].map((match) => match[1]);
    expect(iconValues.every((value) => [...value].every((character) => character.charCodeAt(0) <= 127))).toBe(true);
    expect(shell).toContain("icon: 'DIR'");
    expect(shell).toContain("icon: 'FV'");
    expect(shell).toContain("icon: 'LIVE'");
    expect(shell).toContain("icon: 'FLEET'");
  });

  it('normalizes job lifecycle labels and expand actions on broker, fleet and marketplace work surfaces', () => {
    const operationalSurfaces = [
      read('app/admin/fleet/active-jobs/FleetActiveJobsPage.tsx'),
      read('app/admin/fleet/jobs/page.tsx'),
      read('app/broker/diary/page.tsx'),
      read('app/components/workspace/hercules/booking-register.tsx'),
      read('app/components/workspace/hercules/original/routes/_app/loads.tsx'),
    ];
    for (const surface of operationalSurfaces) {
      if(surface.includes('loadStatusMeta(')){const adapter=read('app/components/workspace/hercules/my-loads-detail-adapter.tsx');expect(adapter).toContain('workspaceJobOperationalLabel(job)');expect(adapter).toContain('classifyWorkspaceJobStage(job)');}
      else expect(surface).toContain('workspaceJobOperationalLabel');
      expect(surface).not.toContain('StatusBadge value={job.current_status || job.status}');
      expect(surface).not.toContain('StatusBadge value={job.current_status ?? job.status}');
      expect(surface).not.toContain('StatusBadge key="status" value={job.current_status ?? job.status}');
    }

    const brokerDiary = read('app/broker/diary/page.tsx');
    expect(brokerDiary).toContain('<HerculesDiaryActions');
    expect(read('app/components/workspace/hercules/diary-booking.tsx')).toContain("aria-label={expanded ? 'Collapse booking' : 'Expand booking'}");
    // Broker jobs and loads open the Hercules detail sheet instead of expanding rows in place.
    expect(read('app/broker/jobs/page.tsx')).toContain('<ShipperBookingRegister role="broker" />');
    expect(read('app/broker/loads/page.tsx')).toContain('<HerculesMyLoads role="broker" />');
    const [bookings, loads] = operationalSurfaces.slice(3);
    for (const register of [bookings, loads]) {
      expect(register).toContain('onRowClick={j=>setSelectedId(j.id)}');
      expect(register).toMatch(/normalizedJobStatus\(j(?:ob)?\)/);
    }
    expect(bookings).toContain('aria-label="Close booking"');
    const mounted=read('app/broker/ShipperBookingRegister.tsx');
    expect(mounted).toContain('onRowClick={j=>setSelectedId(j.id)}');
    expect(mounted).toContain('rowKey={j=>j.id}');
    expect(mounted).toContain('<BookingSheet job={selected} role={role} onClose={()=>setSelectedId(null)} canEdit={canEdit}');
  });

  it('keeps driver work registers on the same operational status vocabulary', () => {
    const driverSurfaces = [
      read('app/driver/jobs/page.tsx'),
      read('app/driver/history/page.tsx'),
      read('app/driver/won-work/page.tsx'),
      read('app/driver/freight-vision/page.tsx'),
    ];
    for (const surface of driverSurfaces) expect(surface).toContain('workspaceJobOperationalLabel');
    expect(driverSurfaces[0]).not.toContain('const STATUS_LABELS');
    expect(driverSurfaces[2]).not.toContain('const STATUS_LABELS');
  });
  it('does not expose internal design/comparison language in dashboard copy', () => {
    const carrier = read('app/components/workspace/hercules/company-owner-reporting.tsx');
    const fleet = read('app/components/workspace/FleetControlDashboardHome.tsx');
    const dispatcher = read('app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx');
    const finance = read('app/components/workspace/FinanceControlDashboardHome.tsx');
    const compliance = read('app/components/workspace/ComplianceControlDashboardHome.tsx');
    expect(customer).not.toContain('same dense operational pattern as Owner Driver');
    expect(customer).not.toContain('same operational control pattern used across XDrive');
    expect(carrier).not.toContain('same operational priority CX gives recent work');
    expect(carrier).not.toContain('bounded job feed');
    expect(carrier).not.toContain('canonical active vehicle');
    expect(fleet).not.toContain('Canonical eligibility is enforced server-side');
    expect(fleet).not.toContain('Canonical vehicle server-side');
    expect(dispatcher).not.toContain('canonical operational eligibility');
    expect(finance).not.toContain('derived finance queue');
    expect(compliance).not.toContain('canonical server contract');
  });
});

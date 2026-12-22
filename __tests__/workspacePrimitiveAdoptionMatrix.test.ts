import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(filePath: string): string {
  return readFileSync(resolve(process.cwd(), filePath), 'utf8');
}

function hasOperationalTablePrimitive(filePath: string): boolean {
  const source = read(filePath);
  return /\bOperationalTable\b|\bDataTable\b|\bJobList\b|<table\b|customer-activity-list|customer-activity-card|driver-load-list|driver-load-row|carrier-cx-booking-list|carrier-cx-booking-card/.test(source);
}

function hasCompactKpiStrip(filePath: string): boolean {
  const source = read(filePath);
  return /\bExchangeKpiStrip\b|\bKpiGrid\b|\bCarrierControlSignals\b|\bKpiCard\b|carrier-cx-stat-grid|driver-dashboard-status|driver-proto-kpis|xd2-kpis/.test(source);
}

function hasActionCentreRoute(filePath: string): boolean {
  if (!existsSync(resolve(process.cwd(), filePath))) return false;
  const source = read(filePath);
  return source.includes('ActionCentrePage') || source.includes('DriverWorkspaceShell');
}

function rowFor(filePath: string) {
  const source = readFileSync(resolve(process.cwd(), filePath), 'utf8');
  return {
    pageHeader: /\bPageHeader\b|\bDashboardHomeHeader\b|\bDriverWorkspaceShell\b/.test(source),
    operationalToolbar: /\bOperationalToolbar\b|\bActionCentrePage\b|driver-tab-strip/.test(source),
    exchangeKpiStrip: /\bExchangeKpiStrip\b|\bKpiGrid\b|\bCarrierControlSignals\b|\bKpiCard\b|carrier-cx-stat-grid|driver-dashboard-status|driver-proto-kpis|xd2-kpis/.test(source),
    operationalTable: /\bOperationalTable\b|\bDataTable\b|\bJobList\b|<table\b|customer-activity-list|customer-activity-card|driver-load-list|driver-load-row|carrier-cx-booking-list|carrier-cx-booking-card/.test(source),
    quickActionGrid: /\bQuickActionGrid\b|\bActionCentrePage\b/.test(source),
    financialSummaryPanel: /\bFinancialSummaryPanel\b/.test(source),
    complianceSummaryPanel: /\bComplianceSummaryPanel\b/.test(source),
    dateRangeSelector: /\bDateRangeSelector\b|\bActionCentrePage\b|\bdateRange\b/.test(source),
    savedViewSelector: /\bSavedViewSelector\b|\bActionCentrePage\b|\bsavedView\b|\bsavedViews\b/.test(source),
  };
}

const activeDriverDashboardFiles = [
  'app/components/workspace/hercules/original/routes/_app/-components/dashboards/driver.tsx',
  'app/components/workspace/hercules/original/routes/_app/-components/dashboards/owner-driver.tsx',
];

const activeAdminDashboardFiles = [
  'app/components/workspace/hercules/company-owner-reporting.tsx',
  'app/components/workspace/FleetControlDashboardHome.tsx',
  'app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx',
  'app/components/workspace/FinanceControlDashboardHome.tsx',
  'app/components/workspace/ComplianceControlDashboardHome.tsx',
  'app/components/workspace/ViewerDashboardHome.tsx',
];

describe('workspace primitive adoption matrix', () => {
  it('ensures each active role dashboard has a principal operational table surface', () => {
    const dashboards = [
      'app/broker/BrokerDashboardHome.tsx',
      'app/customer/CustomerDashboardHome.tsx',
      ...activeDriverDashboardFiles,
      ...activeAdminDashboardFiles,
    ];
    for (const filePath of dashboards) {
      expect(hasOperationalTablePrimitive(filePath), `${filePath} should expose an operational table/list surface`).toBe(true);
    }
    for (const filePath of dashboards.filter((path) => path !== 'app/broker/BrokerDashboardHome.tsx')) {
      const sourcePath = filePath === 'app/customer/CustomerDashboardHome.tsx'
        ? 'app/components/workspace/hercules/original/routes/_app/-components/dashboards/shipper.tsx'
        : filePath;
      if (sourcePath !== filePath) expect(read(filePath)).toContain('<ShipperDashboard');
      expect(hasCompactKpiStrip(sourcePath), `${filePath} should expose a KPI strip`).toBe(true);
    }
  });

  it('ensures action-centre routes for all operational roles use the appropriate workspace primitive', () => {
    expect(hasActionCentreRoute('app/broker/action-centre/page.tsx')).toBe(true);
    expect(hasActionCentreRoute('app/customer/action-centre/page.tsx')).toBe(true);
    expect(hasActionCentreRoute('app/driver/action-centre/page.tsx')).toBe(true);
    expect(hasActionCentreRoute('app/admin/action-centre/page.tsx')).toBe(true);
  });

  it('tracks shared primitive adoption on the active dashboard files', () => {
    const matrix = {
      broker: rowFor('app/broker/BrokerDashboardHome.tsx'),
      customer: rowFor('app/customer/CustomerDashboardHome.tsx'),
      driver: rowFor(activeDriverDashboardFiles[0]),
      ownerDriver: rowFor(activeDriverDashboardFiles[1]),
      carrier: rowFor('app/components/workspace/hercules/company-owner-reporting.tsx'),
      fleet: rowFor('app/components/workspace/FleetControlDashboardHome.tsx'),
      dispatcher: rowFor('app/components/workspace/hercules/original/routes/_app/-components/dashboards/operations.tsx'),
      finance: rowFor('app/components/workspace/FinanceControlDashboardHome.tsx'),
      compliance: rowFor('app/components/workspace/ComplianceControlDashboardHome.tsx'),
      viewer: rowFor('app/components/workspace/ViewerDashboardHome.tsx'),
      operations: rowFor('app/admin/action-centre/page.tsx'),
    };

    expect(matrix.broker.operationalTable).toBe(true);
    expect(matrix.customer.operationalTable).toBe(true);
    expect(matrix.driver.operationalTable).toBe(true);
    expect(matrix.ownerDriver.operationalTable).toBe(true);
    expect(matrix.carrier.operationalTable).toBe(true);
    expect(matrix.fleet.operationalTable).toBe(true);
    expect(matrix.dispatcher.operationalTable).toBe(true);
    expect(matrix.finance.operationalTable).toBe(true);
    expect(matrix.compliance.operationalTable).toBe(true);
    expect(matrix.viewer.operationalTable).toBe(true);
    expect(matrix.operations.operationalToolbar).toBe(true);
    expect(matrix.operations.savedViewSelector).toBe(true);
    expect(matrix.operations.dateRangeSelector).toBe(true);
  });

  it('keeps company owner reporting on original Hercules components', () => {
    const source = read('app/components/workspace/hercules/company-owner-reporting.tsx');

    expect(source).toContain('Reports & Statistics');
    expect(source).toContain('Latest Bookings');
    expect(source).toContain('Feedback in Last 90 Days');
    expect(source).toContain('Compliance - Manage Your Suppliers');
    for (const element of ['<Panel', '<KpiCard', '<JobList', '<RecordRow']) expect(source).toContain(element);
    expect(source).not.toContain('carrier-cx-');
    expect(source).not.toContain('Operational workboard');
    expect(source).not.toContain('OperationalFilters');
    expect(source).not.toContain('<DataTable');
    expect(source).not.toContain('<KpiGrid>');
    expect(source).not.toContain('QuickActionGrid');
    expect(source).not.toContain('FinancialSummaryPanel');
  });

  it('keeps broker degraded metrics tied to dataset presentation state', () => {
    const brokerSource = read('app/broker/BrokerDashboardHome.tsx');
    expect(brokerSource).toContain('const metricState');
    expect(brokerSource).toContain("dataset.availability !== 'available'");
    expect(brokerSource).toContain('dataset.partialData || dataset.limitedData');
  });

  it('keeps RoleDashboards as compatibility exports rather than a second implementation', () => {
    const source = read('app/components/workspace/RoleDashboards.tsx');

    expect(source).toContain('Compatibility exports only');
    expect(source).toContain("from './FleetControlDashboardHome'");
    expect(source).toContain("from './FinanceControlDashboardHome'");
    expect(source).not.toContain('export function CarrierDashboard()');
    expect(source).not.toContain('useCompanyWorkspaceData');
  });
});

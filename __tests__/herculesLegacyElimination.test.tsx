import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../app/admin/_lib/getAccessToken', () => ({ getAccessToken: async () => ({ accessToken: null }) }));
import { DIARY_JOB_SHEET_TABS, HerculesDiaryActions } from '../app/components/workspace/hercules/diary-booking';
import HerculesFleetRegister from '../app/components/workspace/hercules/fleet-register';
import { EMPTY_FLEET_FILTERS, fleetRegister, fleetRoute, matchesDriver, matchesVehicle, type FleetReadiness } from '../app/components/workspace/hercules/fleet-register-model';
import type { WorkspaceDataState } from '../app/components/workspace/useCompanyWorkspaceData';

const read = (file: string) => readFileSync(file, 'utf8');
const LEGACY = [
  ...['CompanyAdminFleetRegister', 'CompanyMarketplaceExchange', 'CxDiaryActions', 'CxDiaryCard', 'CxLoadCard', 'CxQuoteCard', 'Master3150Card', 'OperationalConvergence', 'OwnerPR807DiaryCard', 'OwnerPR807LoadCard', 'OwnerPR807QuoteCard', 'DispatcherControlDashboardHome', 'CarrierOperationsDashboardHome', 'CompanyAdminOperationalOverview', 'CompanyDashboardKpis', 'CompanyDashboardPanel', 'CompanyDashboardActions', 'CompanyDashboardLoadOverview', 'ApprovedMessagesBoard'].map(name => `app/components/workspace/${name}.tsx`),
  'app/components/workspace/OperationalConvergence.module.css', 'app/components/workspace/approved3118', 'app/customer/quotes/CustomerQuotesCxPage.tsx',
  ...['Load', 'Operational', 'Quote'].map(name => `app/driver/_components/ApprovedDriver${name}Card.tsx`), 'app/driver/history/ApprovedDriverDiaryCard.tsx', 'app/driver/_components/OwnerDriver3150LiveDashboard.tsx',
];
const LEGACY_CSS = [
  ...['ApprovedMessagesBoard.module', 'company-admin-dashboard-3118', 'admin-marketplace-identity', 'dashboard-compact-global'].map(name => `app/components/workspace/${name}.css`),
  ...['driver-approved-boards', 'driver-dashboard-cx-close', 'driver-dashboard-prototype-exact', 'driver-dashboard-reference', 'driver-full-prototype', 'driver-integrated-nav', 'driver-prototype-parity', 'xdrive-owner-actions-messages'].map(name => `app/driver/${name}.css`),
  'app/broker/broker-dashboard-convergence.css', 'app/admin/invoices/invoice-register-exchange.css', 'app/admin/settings/settings-exchange.css',
];
function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.posix.join(directory, entry.name);
    return entry.isDirectory() ? sources(file) : /\.(?:[cm]?[jt]sx?|css)$/.test(entry.name) ? [file] : [];
  });
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const available = { availability: 'available', partialData: false, limitedData: false, data: [], queryErrors: [], requested: true, successfulEmpty: false };
function workspace(overrides: Record<string, unknown> = {}, datasets: Record<string, unknown> = {}) {
  return {
    companyId: 'own', loading: false, error: '', refresh: vi.fn(), bids: [], invoices: [], locations: [],
    datasets: { ...Object.fromEntries(['jobs', 'drivers', 'vehicles', 'driverDocuments', 'vehicleDocuments', 'locations'].map(key => [key, available])), ...datasets },
    drivers: [
      { id: 'driver-a', company_id: 'own', display_name: 'Avery Stone', status: 'active', availability_status: 'available' },
      { id: 'driver-b', company_id: 'own', display_name: 'Blake Reed', status: 'active', availability_status: 'available' },
    ],
    vehicles: [{ id: 'vehicle-a', company_id: 'own', reg_plate: 'AB12 CDE', type: 'Luton', assigned_driver_id: 'driver-a', status: 'active' }],
    driverDocuments: [
      { id: 'd1', driver_id: 'driver-a', doc_type: 'driving_licence', status: 'approved', expiry_date: day(200) },
      { id: 'd2', driver_id: 'driver-a', doc_type: 'cpc', status: 'approved', expiry_date: day(-3) },
      { id: 'd3', driver_id: 'driver-b', doc_type: 'driving_licence', status: 'pending', expiry_date: day(10) },
    ],
    vehicleDocuments: [{ id: 'v1', vehicle_id: 'vehicle-a', doc_type: 'mot', status: 'approved', expiry_date: day(-1) }],
    jobs: [], ...overrides,
  } as unknown as WorkspaceDataState;
}
const readiness: FleetReadiness[] = [{ driver_id: 'driver-a', operationally_ready: true, blockers: [] }, { driver_id: 'driver-b', operationally_ready: false, blockers: ['Licence review required'] }];

describe('legacy operational presentation stays removed', () => {
  it.each([...LEGACY, ...LEGACY_CSS])('%s does not return', file => expect(existsSync(file)).toBe(false));
  it('is not imported by any application source', () => {
    const names = LEGACY.map(file => path.basename(file).replace(/\..*$/, '')).join('|');
    const importing = new RegExp(`from\\s+['"][^'"]*/(?:${names})(?:\\.module\\.css)?['"]|import\\s+['"][^'"]*approved3118`);
    expect(sources('app').filter(file => importing.test(read(file)))).toEqual([]);
  });
  it('keeps removed stylesheets and demo board geometry out of every workspace source', () => {
    const removed = new RegExp(`import\\s+['"][^'"]*(?:${LEGACY_CSS.map(file => path.basename(file).replace(/\./g, '\\.')).join('|')})['"]`);
    expect(sources('app').filter(file => removed.test(read(file)))).toEqual([]);
    expect(read('app/driver/layout.tsx')).not.toContain('xdrive-unified-board.css');
  });
  it.each([
    ['app/admin/exchange/page.tsx', 'CompanyExchangeQuotes'], ['app/admin/exchange-quotes/page.tsx', 'CompanyExchangeQuotes'],
    ['app/admin/won-work/page.tsx', 'CompanyWonWork'], ['app/admin/marketplace/page.tsx', 'CompanyAdminMarketplace'],
    ['app/admin/drivers/page.tsx', '<HerculesFleetRegister'], ['app/admin/fleet/vehicles/page.tsx', '<HerculesFleetRegister'],
    ['app/driver/fleet/page.tsx', '<HerculesFleetRegister'], ['app/driver/loads/page.tsx', '<HerculesMarketplace'],
    ['app/driver/jobs/page.tsx', '<DataTable'],  ['app/driver/history/page.tsx', '<HerculesDiaryBooking'],
    ['app/broker/diary/page.tsx', '<HerculesDiaryBooking'], ['app/customer/diary/page.tsx', '<HerculesDiaryBooking'],
    ['app/components/workspace/OperationsDiaryPage.tsx', '<HerculesDiaryBooking'], ['app/customer/quotes/page.tsx', '<HerculesQuoteRegister'],
  ])('%s mounts the Hercules replacement', (file, marker) => expect(read(file)).toContain(marker));
  it('uses the Original driver register and protected Original governance shell without reviving measured CX styling', () => {
    const driver = read('app/driver/jobs/page.tsx');
    for (const marker of ['original/components/data-table', 'original/components/page-header', 'renderExpandedRow=', "<ProtectedRoute allowedRoles={['driver']}>"]) expect(driver).toContain(marker);
    const layout = read('app/super-admin/layout.tsx');
    const governance = read('app/super-admin/_components/SuperAdminWorkspaceShell.tsx');
    expect(layout).toContain('<SuperAdminWorkspaceShell>');
    expect(governance).toContain('<SuperAdminHerculesShell');
    expect(governance).toContain("role: 'platform_owner'");
    expect(layout).not.toContain('xdrive-workspace-measured');
  });
});

describe('booking actions', () => {
  const props = { expanded: false, onToggle: vi.fn(), onOpenTab: vi.fn() };
  it('offers every booking section and maps each to its job sheet section', () => {
    const html = renderToStaticMarkup(<HerculesDiaryActions {...props} />);
    for (const label of ['POD', 'Order', 'Notes', 'History', 'Documents', 'View invoice (£)']) expect(html).toContain(label);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('type="submit"');
    expect(DIARY_JOB_SHEET_TABS).toEqual({ pod: 'pod', order: 'agreement', notes: 'progress', history: 'event-log', documents: 'evidence', invoice: 'invoice' });
  });
  it('respects role-filtered sections and invoice busy state', () => {
    const html = renderToStaticMarkup(<HerculesDiaryActions {...props} expanded visibleTabs={['pod', 'invoice']} disabledTabs={['invoice']} labels={{ invoice: 'Creating Invoice…' }} />);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toMatch(/disabled=""[^>]*>Creating Invoice…/);
    expect(html).not.toContain('Documents');
    expect(renderToStaticMarkup(<HerculesDiaryActions {...props} visibleTabs={[]} />)).not.toContain('View invoice');
  });
});

describe('fleet register', () => {
  it('derives evidence and compliance from records and the readiness service', () => {
    const { drivers, vehicles } = fleetRegister(workspace(), readiness);
    const [a, b] = ['driver-a', 'driver-b'].map(id => drivers.find(driver => driver.id === id)!);
    expect(a).toMatchObject({ compliance: 'Compliant', licence: 'Approved evidence', cpc: 'Expired', identity: 'Not recorded', registration: 'AB12 CDE' });
    expect(b).toMatchObject({ compliance: 'Not Compliant', licence: 'Review required', expiring: true, registration: 'Unassigned' });
    expect(vehicles[0]).toMatchObject({ compliance: 'Expired evidence', driver: 'Avery Stone' });
  });
  it('never presents missing readiness, documents or jobs as compliant or available', () => {
    expect(fleetRegister(workspace(), undefined).drivers.map(driver => driver.compliance)).toEqual(['Not verified', 'Not verified']);
    const missing = { ...available, availability: 'unavailable' };
    const { drivers, vehicles } = fleetRegister(workspace({}, { driverDocuments: missing, vehicleDocuments: missing, jobs: missing }), readiness);
    expect(new Set(drivers.flatMap(driver => [driver.licence, driver.status]))).toEqual(new Set(['Not verified']));
    expect(vehicles[0]).toMatchObject({ status: 'Not verified', compliance: 'Not verified' });
  });
  it('filters drivers and vehicles', () => {
    const { drivers, vehicles } = fleetRegister(workspace(), readiness);
    const names = (tab: Parameters<typeof matchesDriver>[1], filters = {}) => drivers.filter(driver => matchesDriver(driver, tab, { ...EMPTY_FLEET_FILTERS, ...filters })).map(driver => driver.name);
    expect(names('all', { search: 'ab12' })).toEqual(['Avery Stone']);
    expect(names('expiring')).toEqual(['Blake Reed']);
    expect(names('all', { compliance: 'Not Compliant' })).toEqual(['Blake Reed']);
    expect(vehicles.filter(vehicle => matchesVehicle(vehicle, { ...EMPTY_FLEET_FILTERS, type: 'Van' }))).toEqual([]);
  });
  it('keeps owner drivers inside their own workspace routes', () => {
    expect(fleetRoute('/admin/vehicles?edit=1', true)).toBe('/driver/vehicles?edit=1');
    expect(fleetRoute('/admin/documents?type=driver', true)).toBe('/driver/documents?type=driver');
    expect(fleetRoute('/admin/drivers?manage=1', false)).toBe('/admin/drivers?manage=1');
    expect(renderToStaticMarkup(createElement(HerculesFleetRegister, { data: workspace(), driverWorkspace: true }))).not.toContain('/admin/');
  });
  it('renders registers and refuses invented totals when records are unavailable', () => {
    const html = renderToStaticMarkup(<HerculesFleetRegister data={workspace()} standalone />);
    for (const text of ['Avery Stone', 'Blake Reed', 'Total Drivers', 'Archived', 'Add Driver', 'Manage Drivers', 'data-slot="table"']) expect(html).toContain(text);
    const failed = renderToStaticMarkup(<HerculesFleetRegister data={workspace({ drivers: [] }, { drivers: { ...available, availability: 'unavailable' } })} standalone />);
    expect(failed).toContain('Fleet records unavailable or incomplete.');
    expect(failed).toContain('Unavailable');
  });
});

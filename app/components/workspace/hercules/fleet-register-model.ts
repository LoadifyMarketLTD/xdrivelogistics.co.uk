import { classifyWorkspaceJobStage, isCompanyExecutionJob } from '../../../../lib/jobs/workspaceJobStage';
import { unavailable } from '../AdminDashboardShared';
import { companyFleetDrivers, companyFleetVehicles, driverLabel, vehicleLabel } from '../companyFleetRegister';
import type { WorkspaceDataState, WorkspaceDatasetKey, WorkspaceDocument } from '../useCompanyWorkspaceData';
import type { Tone } from './original/lib/status';

export type FleetReadiness = { driver_id: string; operationally_ready: boolean; blockers: string[] };
export type FleetSelection = { kind: 'driver' | 'vehicle'; id: string };
export type FleetTab = 'all' | 'available' | 'on-job' | 'off-duty' | 'expiring' | 'archived' | 'vehicles';
export type FleetFilters = { search: string; status: string; compliance: string; licence: string; type: string };
export const EMPTY_FLEET_FILTERS: FleetFilters = { search: '', status: 'all', compliance: 'all', licence: 'all', type: 'all' };

/** True only when every dataset is complete for the active company; a limited page is not a complete count. */
export const fleetTruth = (data: WorkspaceDataState, keys: WorkspaceDatasetKey[]) =>
  Boolean(data.companyId) && !data.loading && !unavailable(data, keys) && keys.every(key => !data.datasets[key]?.limitedData);

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const isExpiredDocument = (document: WorkspaceDocument) =>
  Boolean(document.expiry_date && Number.isFinite(Date.parse(document.expiry_date)) && document.expiry_date.slice(0, 10) < today());
const expiresWithin30Days = (documents: WorkspaceDocument[]) => documents.some(document => {
  const expiry = Date.parse(document.expiry_date ?? '');
  return Number.isFinite(expiry) && expiry >= Date.now() && expiry <= Date.now() + 30 * 86_400_000;
});

/** Register rows from recorded data. Unknown readiness, evidence and availability stay unknown. */
export function fleetRegister(data: WorkspaceDataState, readiness: FleetReadiness[] | undefined) {
  const truth = (...keys: WorkspaceDatasetKey[]) => fleetTruth(data, keys);
  const ids = (filter: 'available' | 'on-job' | 'off-duty') => new Set(companyFleetDrivers(data, filter).map(driver => driver.id));
  const available = ids('available'), onJob = ids('on-job'), offDuty = ids('off-duty');
  const allVehicles = companyFleetVehicles(data);
  const evidence = (documents: WorkspaceDocument[], pattern: RegExp) => {
    if (!truth('driverDocuments')) return 'Not verified';
    const found = documents.filter(document => pattern.test(document.doc_type ?? ''));
    if (found.some(document => document.status === 'approved' && !isExpiredDocument(document))) return 'Approved evidence';
    return found.some(isExpiredDocument) ? 'Expired' : found.length ? 'Review required' : 'Not recorded';
  };
  const drivers = companyFleetDrivers(data, 'all').map(driver => {
    const assigned = allVehicles.filter(vehicle => vehicle.assigned_driver_id === driver.id);
    const documents = data.driverDocuments.filter(document => document.driver_id === driver.id);
    const ready = readiness?.find(row => row.driver_id === driver.id);
    const expiring = truth('driverDocuments') && expiresWithin30Days(documents);
    return {
      id: driver.id, name: driverLabel(driver), archived: driver.status === 'archived', expiring, ready,
      registration: assigned.map(vehicleLabel).join(', ') || 'Unassigned',
      vehicle: assigned.map(vehicle => vehicle.type || 'Not recorded').join(', ') || 'No vehicle',
      status: !truth('jobs', 'drivers') ? 'Not verified' : onJob.has(driver.id) ? 'On Job' : available.has(driver.id) ? 'Available' : offDuty.has(driver.id) ? 'Off Duty' : driver.status === 'inactive' ? 'Inactive' : 'Not published',
      compliance: ready?.operationally_ready === true ? (expiring ? 'Expiring Soon' : 'Compliant') : ready ? 'Not Compliant' : 'Not verified',
      licence: evidence(documents, /licen[cs]e/i), cpc: evidence(documents, /cpc|dqc/i), identity: evidence(documents, /identity|passport|proof.of.id/i),
      documentTypes: documents.map(document => String(document.doc_type ?? '').toLowerCase()),
    };
  });
  const vehicles = allVehicles.map(vehicle => {
    const driver = drivers.find(row => row.id === vehicle.assigned_driver_id);
    const documents = data.vehicleDocuments.filter(document => document.vehicle_id === vehicle.id);
    const inUse = data.jobs.some(job => job.vehicle_id === vehicle.id && isCompanyExecutionJob(job, data.companyId) && classifyWorkspaceJobStage(job) === 'in_progress');
    const known = truth('vehicleDocuments');
    return {
      id: vehicle.id, registration: vehicleLabel(vehicle), type: vehicle.type ?? 'Not recorded',
      make: [vehicle.make, vehicle.model].filter(Boolean).join(' '), tailLift: vehicle.has_tail_lift === true, driver: driver?.name ?? 'Unassigned',
      status: !truth('jobs', 'vehicles', 'drivers') ? 'Not verified' : inUse ? 'In Use' : driver?.status === 'Available' ? 'Available' : 'Not published',
      pallets: vehicle.pallets_capacity ?? null, payloadKg: vehicle.payload_kg ?? null,
      compliance: known && documents.some(isExpiredDocument) ? 'Expired evidence' : known && expiresWithin30Days(documents) ? 'Expiring Soon' : 'Not verified',
    };
  });
  return { drivers, vehicles };
}
export type FleetRegister = ReturnType<typeof fleetRegister>;
export type FleetDriverRow = FleetRegister['drivers'][number];
export type FleetVehicleRow = FleetRegister['vehicles'][number];

export const driverInTab = (driver: FleetDriverRow, tab: FleetTab) => tab === 'all'
  || (tab === 'available' && driver.status === 'Available') || (tab === 'on-job' && driver.status === 'On Job') || (tab === 'off-duty' && driver.status === 'Off Duty')
  || (tab === 'expiring' && driver.expiring) || (tab === 'archived' && driver.archived);
const contains = (search: string, ...values: string[]) => values.join(' ').toLowerCase().includes(search.trim().toLowerCase());
const chosen = (filter: string, value: string) => filter === 'all' || filter === value;
export const matchesDriver = (driver: FleetDriverRow, tab: FleetTab, filters: FleetFilters) => driverInTab(driver, tab)
  && chosen(filters.status, driver.status) && chosen(filters.compliance, driver.compliance)
  && (filters.licence === 'all' || driver.documentTypes.some(type => type.includes(filters.licence)))
  && contains(filters.search, driver.name, driver.id, driver.registration);
export const matchesVehicle = (vehicle: FleetVehicleRow, filters: FleetFilters) => chosen(filters.type, vehicle.type)
  && chosen(filters.status, vehicle.status) && chosen(filters.compliance, vehicle.compliance)
  && contains(filters.search, vehicle.registration, vehicle.type, vehicle.tailLift ? 'tail lift' : '', vehicle.driver);

const TONES: Record<string, Tone> = {
  Available: 'success', Compliant: 'success', 'Approved evidence': 'success', 'On Job': 'primary', 'In Use': 'primary',
  'Expiring Soon': 'warning', 'Review required': 'warning', 'Off Duty': 'accent', 'Not Compliant': 'danger', Expired: 'danger', 'Expired evidence': 'danger',
};
export const fleetTone = (value: string): Tone => TONES[value] ?? 'neutral';

const DRIVER_ROUTES: Record<string, string> = {
  '/admin/vehicles': '/driver/vehicles', '/admin/drivers': '/driver/drivers', '/admin/diary': '/driver/history',
  '/admin/fleet/future-availability': '/driver/availability', '/admin/fleet/maintenance': '/driver/vehicles',
  '/admin/fleet/compliance': '/driver/documents', '/admin/incidents': '/driver/event-log', '/admin/event-log': '/driver/event-log',
};
/** Owner drivers reach the same records through their own workspace, never through company administration routes. */
export function fleetRoute(href: string, driverWorkspace: boolean) {
  if (!driverWorkspace) return href;
  const [path, query] = href.split('?');
  return (DRIVER_ROUTES[path] ?? '/driver/documents') + (query ? '?' + query : '');
}

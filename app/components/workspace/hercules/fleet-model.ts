import type { WorkspaceDataState } from '../useCompanyWorkspaceData';
import { classifyWorkspaceJobStage, isCompanyExecutionJob } from '../../../../lib/jobs/workspaceJobStage';
import { londonDay } from '../companyAdminDiaryCalendarModel';

type FleetDataset = keyof WorkspaceDataState['datasets'];
export function fleetKnown(data: WorkspaceDataState, ...keys: FleetDataset[]) {
  return !data.loading && keys.every(key => {
    const state = data.datasets[key]; return state.availability === 'available' && !state.partialData && !state.limitedData;
  });
}
export function fleetResourceMetrics(data: WorkspaceDataState, now = new Date()) {
  const driverIds = new Set(data.drivers.map(d => d.id));
  const jobs = data.jobs.filter(job => isCompanyExecutionJob(job, data.companyId));
  const onJob = new Set(jobs.filter(job => classifyWorkspaceJobStage(job) === 'in_progress' && job.assigned_driver_id && driverIds.has(job.assigned_driver_id)).map(job => job.assigned_driver_id!));
  const driversKnown = fleetKnown(data, 'drivers'), utilisationKnown = driversKnown && fleetKnown(data, 'jobs');
  const vehiclesKnown = fleetKnown(data, 'vehicles');
  const motKnown = fleetKnown(data, 'vehicles', 'vehicleDocuments');
  const vehicleIds = new Set(data.vehicles.map(v => v.id));
  const cutoff = now.getTime() + 30 * 86_400_000;
  const motByVehicle = new Map<string, number>();
  for (const doc of data.vehicleDocuments) {
    if (!doc.vehicle_id || !vehicleIds.has(doc.vehicle_id) || !['mot','mot_certificate'].includes(String(doc.doc_type ?? '').toLowerCase()) || String(doc.status??'').toLowerCase()==='rejected') continue;
    const expiry=Date.parse(doc.expiry_date??'');if(!Number.isFinite(expiry))continue;
    if(expiry>(motByVehicle.get(doc.vehicle_id)??-Infinity))motByVehicle.set(doc.vehicle_id,expiry);
  }
  const motDue=[...motByVehicle.values()].filter(expiry=>expiry<=cutoff).length;
  const month = londonDay(now).slice(0,7);
  const jobsByDriver = new Map<string, Set<string>>();
  for(const job of jobs) {
    if(!job.assigned_driver_id || !driverIds.has(job.assigned_driver_id) || !londonDay(job.pickup_datetime).startsWith(month) || !['allocated','in_progress','completed'].includes(classifyWorkspaceJobStage(job))) continue;
    const set = jobsByDriver.get(job.assigned_driver_id) ?? new Set();set.add(job.id);jobsByDriver.set(job.assigned_driver_id,set);
  }
  return { drivers:driversKnown?data.drivers.length:null, onJob:utilisationKnown?onJob.size:null, utilisation:utilisationKnown?(data.drivers.length?Math.round(onJob.size/data.drivers.length*100):0):null, vehicles:vehiclesKnown?data.vehicles.length:null, activeVehicles:null, offRoad:null, motDue:motKnown?motDue:null, onJobIds:onJob, jobsByDriver, jobsKnown:fleetKnown(data,'jobs') };
}

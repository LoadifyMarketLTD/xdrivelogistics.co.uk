import type {WorkspaceLocation,WorkspaceJob,WorkspaceDriver} from '../useCompanyWorkspaceData';
import type {FleetMapPoint} from '../../../admin/fleet/FleetPositionMap';
import {classifyWorkspaceJobStage,isCompanyExecutionJob} from '../../../../lib/jobs/workspaceJobStage';
/** Company-owned bookings and verified company execution jobs are visible; no foreign-only job. */
export function companyLiveBookings(jobs:WorkspaceJob[],companyId:string|null){return companyId?[...new Map(jobs.filter(j=>(j.company_id===companyId||isCompanyExecutionJob(j,companyId))&&classifyWorkspaceJobStage(j)==='in_progress').map(j=>[j.id,j])).values()]:[]}
export const validGPS=(p:WorkspaceLocation|undefined):p is WorkspaceLocation=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
const at=(p:WorkspaceLocation)=>Date.parse(p.recorded_at??p.updated_at??'');
export function newestPositions(rows:WorkspaceLocation[]){
 const latest=new Map<string,WorkspaceLocation>();
 for(const p of rows){const old=latest.get(p.driver_id);if(!old||(Number.isFinite(at(p))&&(!Number.isFinite(at(old))||at(p)>at(old))))latest.set(p.driver_id,p)}
 return latest;
}
export const stalePosition=(p:WorkspaceLocation,now=Date.now())=>!Number.isFinite(at(p))||at(p)>now+60000||now-at(p)>20*60000;
/** Existing authenticated driver scope + matching job assignment. Never estimate GPS. */
export function liveMapPoints(drivers:WorkspaceDriver[],locations:WorkspaceLocation[],jobs:WorkspaceJob[],available:WorkspaceDriver[],showDrivers:boolean,now=Date.now()):FleetMapPoint[]{
 const latest=newestPositions(locations);const free=new Set(available.map(d=>d.id));
 return drivers.flatMap(d=>{const p=latest.get(d.id);if(!validGPS(p))return [];const job=jobs.find(j=>j.id===p.job_id&&j.assigned_driver_id===d.id);const freeDriver=showDrivers&&free.has(d.id)&&!job;if(!job&&!freeDriver)return [];
 return [{driverId:d.id,driverName:d.display_name??'Driver',lat:p.lat,lng:p.lng,jobId:job?.id??null,timestamp:p.recorded_at??p.updated_at,stale:stalePosition(p,now),locationScope:'fleet',visualTone:job?'in-transit':'available'}]});
}

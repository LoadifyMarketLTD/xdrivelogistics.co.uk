import type { MapJob } from '../../components/workspace/hercules/original/components/map/ops-map-types';
import { verifiedLiveTracking } from './ownerTrackingEvidence';
type AssignedJob = {id:string};
type Snapshot = {job_id:string;tracking_active?:boolean;fresh?:boolean;location?:{lat?:number|null;lng?:number|null;recorded_at?:string|null}|null};
/** Exact same-job source only, no fabricated location or stale owner GPS. */
export function driverMapJob(job:AssignedJob,snapshot:Snapshot|undefined,ownerWeb:boolean,origin:string,destination:string):MapJob|null {
  if(!job.id||snapshot?.job_id!==job.id||ownerWeb&&!verifiedLiveTracking(snapshot))return null;
  const pos=snapshot.location;
  if(typeof pos?.lat!=='number'||!Number.isFinite(pos.lat)||Math.abs(pos.lat)>90||
    typeof pos.lng!=='number'||!Number.isFinite(pos.lng)||Math.abs(pos.lng)>180||
    typeof pos.recorded_at!=='string'||!Number.isFinite(Date.parse(pos.recorded_at)))return null;
  const fresh=verifiedLiveTracking(snapshot);
  return {id:job.id,reference:job.id.slice(0,8).toUpperCase(),origin,destination,lat:pos.lat,lng:pos.lng,tone:fresh?'success':'warning',label:fresh?'Live GPS':'Stale position',recordedAt:pos.recorded_at};
}

import type {ReactNode} from 'react';
import type {WorkspaceDataState} from '../../../useCompanyWorkspaceData';
import {fleetKnown,fleetResourceMetrics} from '../../fleet-model';
import type {DriverStatus,Tone} from '../lib/status';
export type FleetProps={data:WorkspaceDataState;onNavigate:(path:string)=>void;onRefresh:()=>void;children?:ReactNode;companyAdmin?:boolean;onOpen?:(kind:'driver'|'vehicle',id:string)=>void;tools?:ReactNode};
export type VehicleStatus='assigned'|'not_assigned';
export const VEHICLE_STATUS:Record<VehicleStatus,{label:string;tone:Tone}>={assigned:{label:'Assigned',tone:'info'},not_assigned:{label:'Not assigned',tone:'neutral'}};
export type Vehicle={id:string;registration:string;type:string;make:string;payloadKg:number|null;mileage:null;assignedDriverId:string|null;motDue:string|null;status:VehicleStatus};
export type Driver={id:string;name:string;company:string;vehicleIds:string[];location:{city:string};hoursToday:null;rating:null;jobsThisMonth:number|null;status:DriverStatus};
const present=(v:string|null|undefined)=>v?.trim() || 'Not supplied';
const state=(s:string|null):DriverStatus=>{switch((s??'').toLowerCase()){case 'available':return 'available';case 'on_job':return 'on_job';case 'on_break':return 'on_break';case 'offline':case 'off_duty':return 'off_duty';default:return 'unknown';}};
export function adaptFleet(data:WorkspaceDataState,now=new Date()){
 const metrics=fleetResourceMetrics(data,now);
 const vehicles:Vehicle[]=data.vehicles.map(v=>{
 const dates=fleetKnown(data,'vehicleDocuments')?data.vehicleDocuments.filter(d=>d.vehicle_id===v.id&&['mot','mot_certificate'].includes((d.doc_type??'').toLowerCase())&&(d.status??'').toLowerCase()!=='rejected'&&Number.isFinite(Date.parse(d.expiry_date??''))).map(d=>d.expiry_date!).sort():[];
 return {id:v.id,registration:present(v.reg_plate),type:present(v.type).replaceAll('_',' '),make:[v.make,v.model].filter(Boolean).join(' ')||'Not supplied',payloadKg:typeof v.payload_kg==='number'&&Number.isFinite(v.payload_kg)?v.payload_kg:null,mileage:null,assignedDriverId:v.assigned_driver_id??null,motDue:dates.at(-1)??null,status:v.assigned_driver_id?'assigned':'not_assigned'};
 });
 const drivers:Driver[]=data.drivers.map(d=>{
 const locations=data.locations.filter(l=>l.driver_id===d.id).sort((a,b)=>String(b.recorded_at??b.updated_at??'').localeCompare(String(a.recorded_at??a.updated_at??'')));
 const l=locations[0];
 return {id:d.id,name:present(d.display_name??d.email),company:'Own company',vehicleIds:vehicles.filter(v=>v.assignedDriverId===d.id).map(v=>v.id),location:{city:l&&Number.isFinite(l.lat)&&Number.isFinite(l.lng)?l.lat.toFixed(4)+', '+l.lng.toFixed(4):'No position recorded'},hoursToday:null,rating:null,jobsThisMonth:metrics.jobsKnown?metrics.jobsByDriver.get(d.id)?.size??0:null,status:metrics.onJob!==null&&metrics.onJobIds.has(d.id)?'on_job':state(d.availability_status)};
 });
 return {data:{drivers,vehicles},index:{vehicleById:new Map(vehicles.map(v=>[v.id,v]))},metrics,anchor:now.getTime(),known:{drivers:fleetKnown(data,'drivers'),vehicles:fleetKnown(data,'vehicles')}};
}

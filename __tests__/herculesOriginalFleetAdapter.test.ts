import {describe,it,expect} from 'vitest';
import {adaptFleet} from '../app/components/workspace/hercules/original/adapters/fleet-ops';
import type {WorkspaceDataState} from '../app/components/workspace/useCompanyWorkspaceData';
import fs from 'node:fs';
const known={availability:'available',partialData:false,limitedData:false};
function fixture():WorkspaceDataState{return {companyId:'a',loading:false,error:'',drivers:[{id:'d',display_name:'Driver',status:'active',availability_status:'busy'}],vehicles:[{id:'v1',reg_plate:'AB12 ABC',type:'van',assigned_driver_id:'d'},{id:'v2',reg_plate:'CD12 EFG',type:'van',assigned_driver_id:'d'}],locations:[],jobs:[],vehicleDocuments:[{id:'mot',vehicle_id:'v1',doc_type:'mot',expiry_date:'2027-01-01',status:'approved'}],datasets:Object.fromEntries(['drivers','vehicles','jobs','vehicleDocuments','locations'].map(k=>[k,known]))} as unknown as WorkspaceDataState;}
describe('Original fleet adapter',()=>{
 it('keeps multi-vehicle assignments and does not invent hours, ratings, mileage or road status',()=>{const a=adaptFleet(fixture(),new Date('2026-12-20'));expect(a.data.drivers[0].vehicleIds).toEqual(['v1','v2']);expect(a.data.drivers[0].hoursToday).toBeNull();expect(a.data.drivers[0].rating).toBeNull();expect(a.data.drivers[0].status).toBe('unknown');expect(a.data.vehicles[0].mileage).toBeNull();expect(a.metrics.activeVehicles).toBeNull();expect(a.metrics.offRoad).toBeNull();});
 it('uses actual MOT expiry and respects unavailable evidence',()=>{const a=fixture();expect(adaptFleet(a).data.vehicles[0].motDue).toBe('2027-01-01');a.datasets.vehicleDocuments={...a.datasets.vehicleDocuments,partialData:true};expect(adaptFleet(a).data.vehicles[0].motDue).toBeNull();expect(adaptFleet(a).metrics.motDue).toBeNull();});
 it('keeps original source page active',()=>{const wrapper=fs.readFileSync('app/components/workspace/hercules/fleet.tsx','utf8');expect(wrapper).toContain('./original/routes/_app/fleet');expect(wrapper).toContain('<OriginalFleet');expect(wrapper).toContain('hercules-source-scoped.css');});
});

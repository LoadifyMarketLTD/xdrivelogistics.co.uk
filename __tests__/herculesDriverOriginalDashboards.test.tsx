import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveLifecycleStages } from '../app/components/workspace/hercules/original/lib/lifecycle';
import { nextDriverStop } from '../app/components/workspace/hercules/original/adapters/driver-dashboard';
import { selectNearbyLoads } from '../app/components/workspace/useNearbyLoadMatches';
import type { WorkspaceJob } from '../app/components/workspace/useCompanyWorkspaceData';

const row=(id:string,extra:object={})=>({id,pickup_area:id,delivery_area:'B',distance_to_pickup_miles:null,...extra}) as Parameters<typeof selectNearbyLoads>[0][number];
describe('original driver dashboards on XDrive data',()=>{
  it('marks only evidenced stages as done and never invents a skipped one',()=>{
    const stages=resolveLifecycleStages([{key:'a',label:'A',evidence:'recorded'},{key:'b',label:'B',evidence:null},{key:'c',label:'C',evidence:'record'},{key:'d',label:'D',evidence:null},{key:'e',label:'E',evidence:null}],false);
    expect(stages.map(stage=>stage.state)).toEqual(['done','not_recorded','done','current','todo']);
    expect(resolveLifecycleStages([{key:'a',label:'A',evidence:null}],true)[0].state).toBe('exception');
  });
  it('orders matching loads by empty distance and leaves unknown distances last',()=>{
    const loads=selectNearbyLoads([row('far',{distance_to_pickup_miles:40}),row('unknown'),row('near',{distance_to_pickup_miles:4}),row('quoted',{myBid:{status:'submitted'}}),row('lorry',{vehicle_type:'artic'})],'van');
    expect(loads.map(load=>load.id)).toEqual(['near','far','unknown']);
  });
  it('points a loaded job at the delivery stop and an unloaded one at the collection',()=>{
    const job=(current_status:string)=>({id:'1',status:current_status,current_status,pickup_location:'COLLECT',delivery_location:'DELIVER'}) as unknown as WorkspaceJob;
    expect(JSON.stringify(nextDriverStop(job('accepted')))).toContain('COLLECT');
    expect(JSON.stringify(nextDriverStop(job('in_transit')))).toContain('DELIVER');
  });
  it('shows prices in the Owner Driver job sheet only',()=>{
    const read=(name:string)=>readFileSync(`app/components/workspace/hercules/original/routes/_app/-components/dashboards/${name}.tsx`,'utf8');
    expect(read('owner-driver')).toMatch(/<DriverJobSheetPanel .*showPrice \/>/);
    expect(read('driver')).toContain('<DriverJobSheetPanel');
    expect(read('driver')).toContain('showPrice={false}');
  });
});

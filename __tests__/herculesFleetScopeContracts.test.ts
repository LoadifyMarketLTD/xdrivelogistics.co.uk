import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(name:string)=>readFileSync('app/admin/fleet/'+name+'/page.tsx','utf8');
describe('Fleet scope and original primitive contracts',()=>{
 for(const name of ['resources','vehicles']){
  it(name+' rejects legacy register dependencies',()=>{
   expect(read(name)).not.toMatch(/WorkspaceUI|VehicleRegisterShell|workspace-filter-rail|workspace-board-layout|carrier-register-action|xdrive-my-fleet-canonical/);
   expect(read(name)).toContain('hercules/original/components/data-table');
  });
  it(name+' remounts on identity change and gates tenant data',()=>{
   expect(read(name)).toContain('JSON.stringify([user?.id,user?.companyId])');
   expect(read(name)).toContain('const data = scopeReady ? raw');
   expect(read(name)).toContain('companyId:null,drivers:[],vehicles:[]');
  });
 }
 it('checks resource ownership before writes',()=>{
  expect(read('resources')).toContain('!data.drivers.some(driver=>driver.id===futureDriverId)');
  expect(read('resources').match(/!data\.vehicles\.some\(vehicle=>vehicle\.id===vehicleId\)/g)).toHaveLength(2);
 });
});

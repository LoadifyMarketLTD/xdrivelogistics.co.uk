import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync(p,'utf8');
function statuses(p:string,name:string){
 const match=read(p).match(new RegExp('const '+name+' = new Set\\(\\[([\\s\\S]*?)\\]\\)'));
 if(!match)throw Error('Missing '+name+' in '+p);
 return [...match[1].matchAll(/'([^']+)'/g)].map(x=>x[1]).sort();
}
describe('GPS execution status agreement',()=>{
 const ingest=statuses('app/api/driver/location/route.ts','ACTIVE_JOB_STATUSES');
 for(const [path,name] of [
 ['app/api/driver/tracking-state/route.ts','ACTIVE_JOB_STATUSES'],
 ['app/api/tracking/jobs/[jobId]/route.ts','ACTIVE'],
 ['app/api/tracking/jobs/[jobId]/share/route.ts','ACTIVE'],
 ['app/api/tracking/share/[token]/route.ts','ACTIVE']
 ])it(path+' matches ingestion',()=>expect(statuses(path,name)).toEqual(ingest));
 it('retains terminal state exclusion',()=>{for(const state of ['delivered','completed','cancelled','paid','invoiced'])expect(ingest).not.toContain(state)});
});

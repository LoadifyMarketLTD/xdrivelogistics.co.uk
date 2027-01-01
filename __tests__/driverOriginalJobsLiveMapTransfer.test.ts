import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { driverMapJob } from '../app/driver/_components/driverOriginalTrackingAdapter';
const jobs=readFileSync('app/driver/jobs/page.tsx','utf8');
const tracking=readFileSync('app/driver/freight-vision/page.tsx','utf8');
describe('original 4179 Driver Jobs and Live Map presentation with existing execution boundary',()=>{
  it('mounts the original jobs structure, not the old board or a second shell',()=>{
    for(const marker of ['<PageContainer','<PageHeader','<KpiCard','<Panel','<TableToolbar','<DataTable','<ProtectedRoute']) expect(jobs).toContain(marker);
    for(const marker of ['driver-board-layout','driver-filter-rail','<HerculesDiaryBooking','<HerculesRegisterHeader','<DriverWorkspaceShell','OperationalExpandAllControl']) expect(jobs).not.toContain(marker);
    expect(jobs).toContain(".eq('assigned_driver_id', driverId)");
    expect(jobs).toContain('isMissingColumnError');
    expect(jobs).toContain('useDriverLocationPublisher');
    expect(jobs).toContain('hasCompletePodEvidence');
    expect(jobs).toContain('isDeliveredAwaitingPod');
    expect(jobs).toContain("router.push('/driver/jobs/' + job.id)");
    expect(jobs).toContain('for (const job of filteredJobs)');
    expect(jobs).toContain('expandedJobIds.has(job.id)');
    expect(jobs).not.toContain('useOps');
    expect(jobs).not.toContain('onNewJob');
  });
  it('preserves exact existing tracking route, refresh, filters and original map rather than legacy CSS',()=>{
    expect(tracking).toContain('original/components/map/ops-map');
    expect(tracking).toContain('<OpsMap jobs={mapPoints} drivers={[]}');
    expect(tracking).toContain(".eq('assigned_driver_id', driverId)");
    expect(tracking).toContain('snapshot?.job_id===job.id');
    expect(tracking).toContain('useVisibleRefresh');
    expect(tracking).toContain('intervalMs: 30_000');
    for(const view of ['split','list','map'])expect(tracking).toContain("'"+view+"'");
    for(const filter of ['on_time','at_risk','late','untracked'])expect(tracking).toContain("setRiskFilter('"+filter+"')");
    expect(tracking).not.toContain('freight-vision-readability.css');
    expect(tracking).not.toContain('driver-freight-vision-prototype');
    expect(tracking).not.toContain('useOps');
  });
  it('projects only exact finite, timestamped same-job real locations; owner requires fresh active tracking',()=>{
    const job={id:'assigned-job'},snapshot={job_id:job.id,tracking_active:true,fresh:true,location:{lat:53.5,lng:-2.2,recorded_at:'2026-12-30T10:00:00Z'}};
    expect(driverMapJob(job,snapshot,true,'Collection','Delivery')).toEqual({id:job.id,reference:'ASSIGNED',origin:'Collection',destination:'Delivery',lat:53.5,lng:-2.2,tone:'success',label:'Live GPS',recordedAt:snapshot.location.recorded_at});
    expect(driverMapJob(job,{...snapshot,job_id:'another-driver-job'},true,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,location:{...snapshot.location,lat:null}},false,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,location:{...snapshot.location,lng:181}},false,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,location:{...snapshot.location,recorded_at:'invalid'}},false,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,fresh:false},true,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,tracking_active:false},true,'a','b')).toBeNull();
    expect(driverMapJob(job,{...snapshot,fresh:false},false,'a','b')).toMatchObject({tone:'warning',label:'Stale position'});
    expect(driverMapJob(job,undefined,true,'a','b')).toBeNull();
  });
  it('restores driver-only expansion using the actual sorted and paginated visible quote rows',()=>{
    const register=readFileSync('app/components/workspace/hercules/quote-register.tsx','utf8');
    const table=readFileSync('app/components/workspace/hercules/original/components/data-table.tsx','utf8');
    expect(register).toContain('toggleExpandAll(visible)');
    expect(register).toContain('for(const item of visible)');
    expect(register).toContain('renderExpandedRow={r=>expandedIds.has(r.id)');
    expect(register).toContain('poster?<DataTable');
    expect(table).toContain('renderVisibleActions?.(visible)');
    expect(table).toContain('sorted.slice(current * pageSize');
  });
});

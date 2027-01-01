import { hasWorkspaceCapability } from '../lib/workspaceRole';
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const read=(f:string)=>readFileSync(f,'utf8');
const adapter=read('app/components/workspace/hercules/company-jobs.tsx');
const original=read('app/components/workspace/hercules/original/routes/_app/jobs.tsx');
const table=read('app/components/workspace/hercules/original/components/data-table.tsx');
const toolbar=read('app/components/workspace/hercules/original/components/table-toolbar.tsx');
const page=read('app/admin/jobs/page.tsx');
describe('Hercules original jobs register at all viewports',()=>{
 it('mounts only the original route and never a legacy alternate renderer, with company-scoped records',()=>{
  expect(page).toContain('<HerculesCompanyJobs');expect(page).not.toContain('JobsOperationalTable');
  expect(page).toContain('allFilteredJobs={hasCompanyJobsRole&&companyRecordsReady?');
  expect(page).toContain('allJobs={hasCompanyJobsRole&&companyRecordsReady&&jobsLoaded');
  expect(existsSync('app/components/workspace/JobsOperationalTable.tsx')).toBe(false);
 });
 it('preserves viewer and finance role read-only job visibility without granting job allocation',()=>{
  for(const role of ['viewer','finance'] as const){expect(hasWorkspaceCapability(role,'jobs.view')).toBe(true);expect(hasWorkspaceCapability(role,'jobs.allocate')).toBe(false);}
  expect(page).toContain("'dispatcher','finance','viewer'");expect(page).toContain("!['finance','viewer'].includes(resolveWorkspaceRole(user))");
 });
 it('keeps canonical responsive table columns and a wrapping original toolbar, without duplicate mobile cards',()=>{
  for(const token of ['DataTable','TableToolbar','RouteCell','StatusBadge','max-lg:hidden','max-xl:hidden','max-md:hidden','header: "Customer"','header: "Status"','header: "Collection"'])expect(original).toContain(token);
  expect(toolbar).toContain('flex flex-col gap-3');expect(toolbar).toContain('lg:flex-row');expect(toolbar).toContain('overflow-x-auto');
  expect(table).toContain('rowKey(row)');
 });
 it('preserves job and contact facts, route, timing, vehicle, cargo, carrier and distance in the detail panel',()=>{
  for(const token of ['j.client.name','dt(j.pickup)','dt(j.delivery)','j.vehicleType','j.cargo?.type','driver(j)','j.awarded_carrier_company_id','j.clientEmail','j.clientPhone','j.paymentTerms','j.exchange_visibility','j.cargo?.notes','j.loadDetailSummary','j.distanceMiles'])expect(adapter).toContain(token);
 });
 it('preserves real guarded create, edit, post, lifecycle, direct invite and open actions',()=>{
  for(const token of ['p.onViewJob(job.id)','p.onEditJob?.(job.id)','p.canEditJob?.(job)','p.canManageJob?.(job)','p.onPostJob(job.id)','allowedStatusTransitions(job.status)','p.onStatusChange(job.id,next)','isDirectInviteEligible(job)','p.onDirectInvite(job)'])expect(adapter).toContain(token);
  expect(original).toContain('p.canCreateJob!==false');expect(original).toContain('onClick={p.onNewJob}');
 });
 it('keeps one keyed, paginated table and expandable detail action available on compact viewports',()=>{
  expect(original).toContain('rowKey={(j) => j.id}');expect(original).toContain('pageSize={p.perPage}');
  expect(original).toContain('renderExpandedRow={p.expanded?p.details:undefined}');
  expect(adapter).toContain('setExpanded(v=>!v)');expect(adapter).toContain('!p.allFilteredJobs.length');
  expect(adapter).toContain('DialogContent');expect(adapter).toContain('Open full job details');
 });
});

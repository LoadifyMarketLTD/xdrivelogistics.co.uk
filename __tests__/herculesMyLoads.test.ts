import {describe,it,expect} from 'vitest';
import {ownedCompanyLoads} from '../app/components/workspace/hercules/my-loads-model';
import {loadStatusMeta,loadVisibilityMeta,pending} from '../app/components/workspace/hercules/my-loads-detail-adapter';
import type {WorkspaceJob,WorkspaceBid} from '../app/components/workspace/useCompanyWorkspaceData';
describe('Hercules My loads ownership boundary',()=>{
 const rows=[{id:'owned',companyId:'A',assignedCompanyId:'B'},{id:'foreign',companyId:'B',assignedCompanyId:'A'}];
 it('excludes another company loads even when assigned to active carrier',()=>expect(ownedCompanyLoads(rows,'A').map(j=>j.id)).toEqual(['owned']));
 it('fails closed without active company identity',()=>{expect(ownedCompanyLoads(rows,null)).toEqual([]);expect(ownedCompanyLoads(rows,'')).toEqual([])});
});

describe('exact 4179 posting status adapter',()=>{
 const job=(status:string,extra:Partial<WorkspaceJob>={})=>({id:'own',company_id:'A',status,current_status:status,...extra} as WorkspaceJob);
 it('renders original labels/tones but preserves real lifecycle',()=>{
  expect(loadStatusMeta(job('draft'),0)).toEqual({label:'Draft',tone:'neutral'});
  expect(loadStatusMeta(job('posted'),0)).toEqual({label:'Open',tone:'info'});
  expect(loadStatusMeta(job('posted'),1)).toEqual({label:'Quoted',tone:'primary'});
  expect(loadStatusMeta(job('expired'),0)).toEqual({label:'Expired',tone:'neutral'});
  expect(loadStatusMeta(job('cancelled'),0).tone).toBe('danger');
 });
 it('never labels draft visibility public; keeps actual direct and group scopes',()=>{
  expect(loadVisibilityMeta(job('draft',{exchange_visibility:'exchange'}))).toEqual({label:'Private',tone:'neutral'});
  expect(loadVisibilityMeta(job('posted',{exchange_visibility:'exchange'}))).toEqual({label:'Public',tone:'neutral'});
  expect(loadVisibilityMeta(job('posted',{visibility_group_id:'group'}))).toEqual({label:'Private group',tone:'accent'});
  expect(loadVisibilityMeta(job('posted',{direct_invite_company_id:'B'}))).toEqual({label:'Direct booking',tone:'primary'});
 });
 it('does not count archived submitted quotes as pending',()=>{expect(pending([{status:'submitted',poster_archived_at:'2027-01-01'},{status:'submitted'},{status:'accepted'}] as WorkspaceBid[])).toBe(1)});
});
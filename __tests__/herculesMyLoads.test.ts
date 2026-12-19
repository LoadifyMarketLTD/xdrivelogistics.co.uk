import {describe,it,expect} from 'vitest';
import {ownedCompanyLoads} from '../app/components/workspace/hercules/my-loads-model';
describe('Hercules My loads ownership boundary',()=>{
 const rows=[{id:'owned',companyId:'A',assignedCompanyId:'B'},{id:'foreign',companyId:'B',assignedCompanyId:'A'}];
 it('excludes another company loads even when assigned to active carrier',()=>expect(ownedCompanyLoads(rows,'A').map(j=>j.id)).toEqual(['owned']));
 it('fails closed without active company identity',()=>{expect(ownedCompanyLoads(rows,null)).toEqual([]);expect(ownedCompanyLoads(rows,'')).toEqual([])});
});

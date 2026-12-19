import {describe,expect,it} from 'vitest';
import {daysToExpiry,documentMetrics,documentState,filterDocuments,scopedDocuments,type CompanyComplianceRecord} from '../app/components/workspace/hercules/compliance-register-model';
const now=new Date('2026-12-12T12:00:00Z');
const doc=(id:string,patch:Partial<CompanyComplianceRecord>={}):CompanyComplianceRecord=>({id,company_id:'a',doc_type:'goods_in_transit',file_path:null,status:'approved',expiry_date:'2027-04-01',review_notes:null,created_at:'2026-01-01',updated_at:'2026-01-01',...patch});
describe('Hercules company compliance register',()=>{
 it('isolates company and deduplicates rows',()=>expect(scopedDocuments([doc('1'),doc('1'),doc('2',{company_id:'b'})],'a').map(d=>d.id)).toEqual(['1']));
 it('never reports unavailable records as zero or a compliance pass',()=>expect(documentMetrics([],false,now)).toEqual({approval:null,expiring:null,attention:null,review:null}));
 it('uses actual zero only for an available empty register',()=>expect(documentMetrics([],true,now)).toEqual({approval:null,expiring:0,attention:0,review:0}));
 it('computes recorded review and expiry states without new document obligations',()=>{
 const rows=[doc('1'),doc('2',{expiry_date:'2026-12-12'}),doc('3',{expiry_date:'2026-12-11'}),doc('4',{status:'pending'}),doc('5',{status:'rejected',doc_type:'public_liability'})];
 expect(documentMetrics(rows,true,now)).toEqual({approval:40,expiring:1,attention:2,review:1});
 expect(daysToExpiry('2026-12-12',now)).toBe(0);expect(documentState(rows[2],now)).toBe('expired');
 expect(filterDocuments(rows,'needs_attention','public liability',now).map(d=>d.id)).toEqual(['5']);
 });
});

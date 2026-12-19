import {describe,it,expect} from 'vitest';
import {wonMetrics,matchesWon,customerQuoteMetrics,receivedBidMetrics} from '../app/components/workspace/hercules/commercial-register-model';
describe('Company Admin Hercules commercial registers',()=>{
 it('uses canonical awarded, allocated, executing and delivered stages without double counting',()=>{
 const rows=[{id:'1',status:'awarded'},{id:'2',status:'accepted'},{id:'3',status:'in_transit'},{id:'4',status:'delivered'},{id:'4',status:'delivered'},{id:'5',status:'cancelled'}];
 expect(wonMetrics(rows,true)).toEqual({total:5,awarded:1,allocated:1,live:1,completed:1});
 expect(wonMetrics([],false)).toBeNull();
 expect(matchesWon({id:'x',status:'cancelled',pickup_location:'London'},'exceptions','london')).toBe(true);
 });
 it('isolates customer quotes and refuses unavailable totals',()=>{
 const rows=[{id:'1',company_id:'a',status:'draft'},{id:'1',company_id:'a',status:'draft'},{id:'2',company_id:'a',status:'converted'},{id:'3',company_id:'b',status:'sent'}];
 expect(customerQuoteMetrics(rows,'a',true)).toEqual({draft:1,sent:0,accepted:1,declined:0});
 expect(customerQuoteMetrics(rows,'a',false)).toBeNull();
 });
 it('keeps pending carrier acceptance distinct from accepted bids, and ignores another company',()=>{
 const rows=[{id:'1',job_id:'j',owner_company_id:'a',bid_status:'submitted'},{id:'2',job_id:'j',owner_company_id:'a',bid_status:'submitted'},{id:'3',job_id:'k',owner_company_id:'a',bid_status:'accepted'},{id:'4',job_id:'k',owner_company_id:'b',bid_status:'accepted'}];
 expect(receivedBidMetrics(rows,'a',true,new Set(['j']))).toEqual({submitted:2,postings:2,pending:1,accepted:1});
 expect(receivedBidMetrics(rows,'a',true,null)?.pending).toBeNull();
 });
});

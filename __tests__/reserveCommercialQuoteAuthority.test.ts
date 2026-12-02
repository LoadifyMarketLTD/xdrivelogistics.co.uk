import {describe,it,expect} from 'vitest';
import {applyPersonalBids,type LiveJob} from '../driver-pwa-reserve/src/liveApi';
import {canCancelQuote,reserveJobs,wonQuote} from '../driver-pwa-reserve/src/reserveLists';
const base={id:'job',from:'A',to:'B',pickup:'',delivery:'',vehicle:'LWB',weight:1,notes:'',status:'OPEN',marketplaceListed:true,quote:70,bidId:'bid',personalBid:true,bidStatus:'submitted'} as LiveJob;
describe('Commercial quote authority and chronological history',()=>{
 it('only permits cancellation of a personal active bid with its real identifier',()=>{expect(canCancelQuote(base)).toBe(true);for(const extra of [{personalBid:false},{bidId:undefined},{bidStatus:'rejected'},{bidStatus:'withdrawn'},{bidStatus:'accepted'},{quoteOutcome:'AWARDED'}])expect(canCancelQuote({...base,...extra} as LiveJob)).toBe(false)});
 it('keeps won bids in Submitted without a cancel action',()=>{const j={...base,bidStatus:'accepted'};expect(wonQuote(j)).toBe(true);expect(reserveJobs([j],'Quotes')).toEqual([j]);expect(canCancelQuote(j)).toBe(false)});
 it('does not overwrite the latest personal bid with older withdrawn history',()=>{const j=applyPersonalBids([base],{bids:[{id:'new',jobId:'job',amount:80,status:'submitted',createdAt:'2026-12-02T12:00:00Z'},{id:'old',jobId:'job',amount:70,status:'withdrawn',createdAt:'2026-12-02T11:00:00Z'}]})[0];expect(j.bidId).toBe('new');expect(j.quote).toBe(80);expect(canCancelQuote(j)).toBe(true)});
});

import { describe, expect, it } from 'vitest';
import { exchangeQuoteMetrics } from '../app/components/workspace/hercules/exchange-register';

const bid = (id:string,status:string,company_id='company-a',currency='GBP',amount:number|null=100) => ({id,status,company_id,currency,amount,bid_price_gbp:amount});
describe('Hercules exchange quote metrics',()=>{
  it('counts only the active company, deduplicates repeated records and excludes withdrawn from decisions',()=>{
    const accepted=bid('a','accepted');
    const m=exchangeQuoteMetrics([accepted,accepted,bid('b','submitted'),bid('c','rejected'),bid('d','withdrawn'),bid('e','accepted','company-b')],'company-a',true);
    expect(m).toMatchObject({live:1,won:1,lost:1,decided:2,winRate:50,total:{amount:100,currency:'GBP'}});
  });
  it('returns unavailable for partial or unresolved data',()=>{
    expect(exchangeQuoteMetrics([],null,true)).toBeNull();
    expect(exchangeQuoteMetrics([],'company-a',false)).toBeNull();
  });
  it('distinguishes a genuine zero from no decisions',()=>{
    expect(exchangeQuoteMetrics([],'company-a',true)).toEqual({live:0,won:0,lost:0,decided:0,winRate:null,total:null});
  });
  it('preserves an archived outcome without counting it as active',()=>{
    expect(exchangeQuoteMetrics([{...bid('a','accepted'),bidder_archived_at:'2026-12-12'},{...bid('b','submitted'),bidder_archived_at:'2026-12-12'}],'company-a',true)).toMatchObject({live:0,won:1,lost:0,decided:1,winRate:100});
  });
  it('never adds currencies or fabricates a missing price',()=>{
    expect(exchangeQuoteMetrics([bid('a','accepted'),bid('b','accepted','company-a','EUR')],'company-a',true)?.total).toBeNull();
    expect(exchangeQuoteMetrics([bid('a','accepted','company-a','GBP',null)],'company-a',true)?.total).toBeNull();
  });
});

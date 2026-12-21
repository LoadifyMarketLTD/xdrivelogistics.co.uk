import { describe,it,expect } from 'vitest';
import { DEFAULT_REGISTER_FILTERS,parseRegisterFilters,registerMatches,registerPage,type RegisterRow } from '../lib/marketplaceRegister';
const now=Date.parse('2026-12-21T10:00:00Z');
const company='company-a';
const rows:RegisterRow[]=Array.from({length:301},(_,i)=>({
 id:'job-'+i,pickup_location:i===300?'Unique collection':'Blackburn',pickup_postcode:i===300?'SW1':'BB1',
 delivery_location:'Manchester',pickup_datetime:'2026-12-21T15:00:00Z',pickup_time_slot:i===300?'ASAP':'12:00',
 vehicle_type:i===300?'artic':'luton',posterName:'Member '+i,exchange_visibility:i===300?'direct':'exchange',
 budget_amount:'10.01',currency:'GBP',myBid:i===300?{company_id:company,status:'submitted'}:null,
}));
describe('Hercules complete authorized register contract',()=>{
 it('filters records beyond legacy 250 limit before pagination',()=>{
  const p=registerPage(rows,{...DEFAULT_REGISTER_FILTERS,search:'Unique collection'},company,now,1,10);
  expect(p.rows.map(r=>r.id)).toEqual(['job-300']);expect(p.total).toBe(1);expect(p.summary.live).toBe(301);
 });
 it.each(['urgent','private','quoted_by_me'] as const)('quick %s finds rows on other pages',filter=>{
  const p=registerPage(rows,{...DEFAULT_REGISTER_FILTERS,filter},company,now,1,10);
  expect(p.rows.map(r=>r.id)).toEqual(['job-300']);expect(p.summary.quoted).toBe(1);
 });
 it('returns stable global options and KPI totals independent of page and quick filters',()=>{
  const p=registerPage(rows,DEFAULT_REGISTER_FILTERS,company,now,31,10);
  expect(p.page).toBe(31);expect(p.rows).toHaveLength(1);expect(p.summary.postedValue).toEqual({amount:3013.01,currency:'GBP'});expect(p.summary.regions).toEqual(['BB','SW']);expect(p.summary.vehicles).toEqual(['artic','luton']);
  expect(registerPage(rows,{...DEFAULT_REGISTER_FILTERS,vehicle:'artic',region:'SW'},company,now,99,10).page).toBe(1);
 });
 it('never labels foreign or archived bids as own active quotes',()=>{
  const foreign={...rows[300],myBid:{company_id:'other',status:'submitted'}};
  const archived={...rows[300],myBid:{company_id:company,status:'submitted',bidder_archived_at:'2026-12-21'}};
  for(const row of [foreign,archived])expect(registerMatches(row,{...DEFAULT_REGISTER_FILTERS,filter:'quoted_by_me'},company,now)).toBe(false);
 });
 it('does not add different currencies or unknown amounts',()=>{
  expect(registerPage([...rows,{...rows[0],currency:'EUR'}],DEFAULT_REGISTER_FILTERS,company,now,1,10).summary.postedValue).toBeNull();
  expect(registerPage([...rows,{...rows[0],budget_amount:null}],DEFAULT_REGISTER_FILTERS,company,now,1,10).summary.postedValue).toBeNull();
 });
 it('date filters exclude missing and past timestamps',()=>{
  const q={...DEFAULT_REGISTER_FILTERS,when:'today'} as const;
  expect(registerMatches(rows[300],q,company,now)).toBe(true);
  for(const value of [null,'2026-12-20T10:00:00Z'])expect(registerMatches({...rows[300],pickup_datetime:value},q,company,now)).toBe(false);
 });
 it('normalizes query input and rejects unsupported filters',()=>{
  expect(parseRegisterFilters(new URLSearchParams('quickFilter=invalid&quickWhen=bad&quickSearch=%20job%20'))).toEqual({...DEFAULT_REGISTER_FILTERS,search:'job'});
 });
});
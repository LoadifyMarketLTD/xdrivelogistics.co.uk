import { canonicalQuoteStage, type QuoteLifecycleRecord } from './quotes/canonicalQuote';

export type RegisterQuickFilters = { filter:'live'|'urgent'|'private'|'quoted_by_me'; search:string; region:string; vehicle:string; when:'any'|'today'|'tomorrow'|'week' };
export const DEFAULT_REGISTER_FILTERS: RegisterQuickFilters = {filter:'live',search:'',region:'all',vehicle:'all',when:'any'};
type RegisterBid = QuoteLifecycleRecord & { company_id:string|null; created_at?:string; id?:string };
export type RegisterRow = {
  id:string; pickup_location?:string|null; pickup_postcode?:string|null; delivery_location?:string|null; delivery_postcode?:string|null;
  pickup_datetime?:string|null; pickup_time_slot?:string|null; requested_vehicle_label?:string|null; requested_vehicle_type?:string|null; vehicle_type?:string|null;
  requested_cargo_label?:string|null; cargo_type?:string|null; posterName:string; posterMemberCode?:string|null; booking_reference?:string|null;
  exchange_visibility?:string|null; budget_amount?:number|string|null; currency?:string|null; myBid:RegisterBid|null;
};
export type RegisterSummary = {live:number; urgent:number; privateCount:number; quoted:number; postedValue:{amount:number;currency:string}|null; regions:string[]; vehicles:string[]};
export function registerVehicle(row:RegisterRow){return row.requested_vehicle_label||row.requested_vehicle_type?.replace(/_/g,' ')||row.vehicle_type?.replace(/_/g,' ')||'Vehicle not specified'}
export function registerRegion(row:RegisterRow){return row.pickup_postcode?.trim().toUpperCase().match(/^[A-Z]+/)?.[0]??''}
export function registerUrgent(row:RegisterRow){return row.pickup_time_slot?.trim().toUpperCase()==='ASAP'}
export function registerPrivate(row:RegisterRow){return row.exchange_visibility==='direct'||row.exchange_visibility==='private_group'}
export function registerQuoted(row:RegisterRow,companyId:string){const bid=row.myBid;if(!bid||bid.company_id!==companyId||bid.status==='expired'||bid.bidder_archived_at)return false;return ['submitted','viewed','shortlisted'].includes(canonicalQuoteStage(bid,'bidder'))}
export function parseRegisterFilters(params:URLSearchParams):RegisterQuickFilters {
  const filter=params.get('quickFilter'),when=params.get('quickWhen');
  return {filter:filter==='urgent'||filter==='private'||filter==='quoted_by_me'?filter:'live',when:when==='today'||when==='tomorrow'||when==='week'?when:'any',search:(params.get('quickSearch')??'').trim().slice(0,160),region:(params.get('quickRegion')??'all').slice(0,12),vehicle:(params.get('quickVehicle')??'all').slice(0,100)};
}
export function registerMatches(row:RegisterRow,q:RegisterQuickFilters,companyId:string,now:number){
  if(q.filter==='urgent'&&!registerUrgent(row)||q.filter==='private'&&!registerPrivate(row)||q.filter==='quoted_by_me'&&!registerQuoted(row,companyId))return false;
  if(q.region!=='all'&&registerRegion(row)!==q.region||q.vehicle!=='all'&&registerVehicle(row)!==q.vehicle)return false;
  const delta=(row.pickup_datetime?Date.parse(row.pickup_datetime):NaN)-now, day=86400000;
  if(q.when!=='any'&&(!Number.isFinite(delta)||delta<0||(q.when==='today'?delta>=day:q.when==='tomorrow'?delta<day||delta>=2*day:delta>=7*day)))return false;
  const needle=q.search.trim().toLowerCase();
  return !needle||[row.id,row.booking_reference,row.pickup_location,row.pickup_postcode,row.delivery_location,row.delivery_postcode,row.posterName,row.posterMemberCode,registerVehicle(row),row.requested_cargo_label,row.cargo_type].some(v=>String(v??'').toLowerCase().includes(needle));
}
export function registerPage<T extends RegisterRow>(rows:T[],q:RegisterQuickFilters,companyId:string,now:number,requestedPage:number,pageSize:number){
  const currencies=new Set(rows.map(row=>row.currency||'GBP'));
  let cents=0,valid=true;
  for(const row of rows){const value=row.budget_amount;if(value==null||String(value).trim()===''||!Number.isFinite(Number(value))){valid=false;break;}cents+=Math.round(Number(value)*100)}
  const currency=currencies.values().next().value??'GBP';
  try{new Intl.NumberFormat('en-GB',{style:'currency',currency})}catch{valid=false}
  const summary:RegisterSummary={live:rows.length,urgent:rows.filter(registerUrgent).length,privateCount:rows.filter(registerPrivate).length,quoted:rows.filter(row=>registerQuoted(row,companyId)).length,postedValue:valid&&currencies.size<=1&&Number.isSafeInteger(cents)?{amount:cents/100,currency}:null,regions:[...new Set(rows.map(registerRegion).filter(Boolean))].sort(),vehicles:[...new Set(rows.map(registerVehicle))].sort()};
  const filtered=rows.filter(row=>registerMatches(row,q,companyId,now));
  const total=filtered.length,totalPages=Math.max(1,Math.ceil(total/pageSize));
  const page=Math.min(totalPages,Math.max(1,Number.isSafeInteger(requestedPage)?requestedPage:1));
  return {rows:filtered.slice((page-1)*pageSize,page*pageSize),total,totalPages,page,summary};
}
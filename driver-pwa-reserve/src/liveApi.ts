// Production driver API adapter. Only publishable Supabase keys are accepted.
import { extractPublicOutcode } from './routeLabel';
const base = import.meta.env.PROD ? '/api/driver' : '/xdrive-api/driver';
const QA_MOCK = import.meta.env.VITE_CX4A_QA_MOCK === '1';
type Json = Record<string, unknown>;
export type LiveSession = { token: string; refreshToken: string; expiresAt: number };
export type LiveStopHandover = {
  version?: number;
  capturedAt?: string | null;
  customerReference?: string | null;
  itemCount?: number | null;
  packaging?: string | null;
  weightKg?: number | null;
  etaAt?: string | null;
  etaMinutes?: number | null;
  notes?: string | null;
  recipientName?: string | null;
  leftAt?: string | null;
  deliveryStatus?: string | null;
  deliveredOn?: string | null;
  photoPaths?: string[];
  documentPaths?: string[];
  signaturePath?: string | null;
  canonicalFinalPod?: boolean;
  stopKind?: string | null;
  cancellation?: Record<string, unknown> | null;
  exception?: Record<string, unknown> | null;
  returnInstruction?: Record<string, unknown> | null;
};
export type LiveStop = {
  id:string;
  type:'collection'|'delivery';
  sequence:number;
  address:string;
  company?:string;
  contactPerson?:string;
  contactNotes?:string;
  telephone?:string;
  timeWindowFrom?:string;
  timeWindowTo?:string;
  status:'pending'|'en_route'|'arrived'|'completed'|'cancelled'|'skipped';
  notes?:string;
  enRouteAt?:string;
  arrivedAt?:string;
  completedAt?:string;
  cancelledAt?:string;
  handover?:LiveStopHandover|null;
};
export type LiveJob = {
  id: string; from: string; to: string; fromOutcode?: string; toOutcode?: string; pickup: string; delivery: string;
  vehicle: string; weight: number; notes: string; status: 'OPEN' | 'ALLOCATED' | 'ON_WAY_TO_PICKUP' | 'ON_SITE_PICKUP' | 'LOADED' | 'ON_WAY_TO_DELIVERY' | 'ON_SITE_DELIVERY' | 'POD_SUBMITTED' | 'DELIVERED';
  company?: string; memberCompanyId?: string; companyPublicId?: string; publicMemberPhone?: string; memberSince?: string; memberType?: string; guideAmount?: number; guideCurrency?: string; fixedPrice?: boolean; pickupDisplay?: string; deliveryDisplay?: string; quoteTransportStatus?: string; terms?: string; postedAt?: string; distanceMiles?: number; travelMinutes?: number;
  quote?: number; quoteSubmittedAt?: string; quoteOutcome?: 'UNSUCCESSFUL' | 'CANCELLED' | 'AWARDED';
  bidId?: string; bidStatus?: string; quoteEtaMinutes?: number; quoteNotes?: string;
  personalBid?: boolean; // true only for records returned by authenticated /mobile/bids personal quote history
  offerId?: string; acceptanceRequired?: boolean; offerExpired?: boolean; acceptanceBlocked?: boolean; offerQuoteStatus?: string; backendStatus?: string; podRecorded?: boolean; podEvidenceComplete?: boolean;
  marketSearch?: { pickupAt?:string; vehicleType?:string; vehicleLabel?:string; cargo?:string; cargoLabel?:string; body?:string; loadType?:string };
  marketplaceListed?: boolean; // True only for a job returned by the live marketplace feed.
  pickupDate?: string; deliveryDate?: string; pickupAddress?: string; deliveryAddress?: string;
  customerRef?: string; yourRef?: string; legacyReferences?: string[]; service?: string;
  items?: number; packaging?: string; hardCopyPodRequired?: boolean;
  statusHistory?: Array<{ status: string; at: string; notes?: string }>;
  clientName?: string; contactName?: string; contactPhone?: string;
  collectionPhotos?: string[]; deliveryPhotos?: string[]; podPhotos?: string[];
  routeStops?: LiveStop[];
  isTest?: boolean;
};
const obj = (value: unknown): Json => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {};
const str = (value: unknown): string => typeof value === 'string' ? value : '';
const num = (value: unknown): number | undefined => value == null || value === '' || !Number.isFinite(Number(value)) ? undefined : Number(value);
const dateTime = (value: unknown): string => {
  const raw = str(value);
  if (!raw) return 'Not provided';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? 'Not provided' : date.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
};
const date = (value: unknown): string => {
  const raw = str(value);
  if (!raw) return '';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleDateString('en-GB', { timeZone: 'Europe/London' });
};
const get = (row: Json, ...keys: string[]): unknown => keys.map(k => row[k]).find(v => v !== null && v !== undefined && v !== '');
// Same public job reference used by XDrive's assigned-job API (XDL- + first 8
// UUID characters). Never expose an internal UUID as a customer-facing reference.
export function platformJobReference(jobId: string, apiReference?: unknown): string {
  const canonical = str(apiReference).trim();
  if (/^XDL-[A-F0-9]{8}$/i.test(canonical)) return canonical.toUpperCase();
  const match = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(jobId);
  return match ? 'XDL-' + match[1].toUpperCase() : '';
}
async function jsonFetch(url: string, init?: RequestInit, timeoutMs?: number): Promise<Json> {
  // Each feed must settle: one stalled endpoint must not freeze the entire app.
  const isWrite = init?.method && !['GET', 'HEAD'].includes(init.method.toUpperCase());
  const deadlineMs = timeoutMs ?? (isWrite ? 25000 : 12000);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deadlineMs);
  const relayAbort = () => abort.abort();
  init?.signal?.addEventListener('abort', relayAbort, { once: true });
  try {
    const response = await fetch(url, { ...init, signal: abort.signal, headers: { Accept: 'application/json', ...init?.headers }, cache: 'no-store' });
    const body = obj(await response.json().catch(() => ({})));
    if (!response.ok) throw new Error('HTTP '+response.status+': '+(str(body.error_description) || str(body.msg) || str(body.error) || 'API request failed'));
    return body;
  } catch (error) {
    if (abort.signal.aborted && !init?.signal?.aborted) {
      throw new Error(isWrite ? 'Request timed out. Its result is unknown. Refresh before attempting the action again.' : 'Live service did not respond within '+Math.round(deadlineMs/1000)+' seconds.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener('abort', relayAbort);
  }
}
export type LoadDisposition = 'saved'|'hidden';
export type LoadPreferenceScope = {userId:string;companyId:string;rows:Record<string,LoadDisposition>};
const validUuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
async function preferenceRest(token:string,path:string,init:RequestInit={}):Promise<unknown>{
  const config=await getLiveConfig(),url=str(config.supabaseUrl),key=str(config.supabaseAnonKey);
  if(!token||url!=='https://jqxlauexhkonixtjvljw.supabase.co'||!key)throw new Error('Verified load preference configuration unavailable');
  const response=await fetch(url+path,{...init,headers:{apikey:key,Authorization:'Bearer '+token,Accept:'application/json',...init.headers},cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('Load preference service unavailable');return response.json();
}
export async function readLoadPreferences(token:string):Promise<LoadPreferenceScope>{
  const user=obj(await preferenceRest(token,'/auth/v1/user'));if(!validUuid(user.id))throw new Error('User identity unavailable');
  const q=new URLSearchParams({select:'company_id,user_id,status,app_access',user_id:'eq.'+user.id,status:'eq.active',app_access:'eq.true',limit:'2'});
  const raw=await preferenceRest(token,'/rest/v1/drivers?'+q);if(!Array.isArray(raw)||raw.length!==1)throw new Error('Verified driver workspace unavailable');const driver=obj(raw[0]);
  if(driver.user_id!==user.id||!validUuid(driver.company_id)||driver.status!=='active'||driver.app_access!==true)throw new Error('Verified driver company unavailable');
  const query=new URLSearchParams({select:'job_id,disposition',user_id:'eq.'+user.id,company_id:'eq.'+driver.company_id,limit:'1000'});
  const entries=await preferenceRest(token,'/rest/v1/marketplace_load_dispositions?'+query);if(!Array.isArray(entries))throw new Error('Invalid load preferences');
  const rows:Record<string,LoadDisposition>={};for(const item of entries){const r=obj(item);if(validUuid(r.job_id)&&(r.disposition==='saved'||r.disposition==='hidden'))rows[r.job_id]=r.disposition;}
  return {userId:user.id,companyId:driver.company_id,rows};
}
export async function writeLoadPreference(token:string,scope:LoadPreferenceScope,jobId:string,disposition:LoadDisposition):Promise<void>{
  if(!validUuid(jobId)||!validUuid(scope.userId)||!validUuid(scope.companyId)||!['saved','hidden'].includes(disposition))throw new Error('Invalid load preference');
  const data=await preferenceRest(token,'/rest/v1/marketplace_load_dispositions?on_conflict=user_id,company_id,job_id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({user_id:scope.userId,company_id:scope.companyId,job_id:jobId,disposition,updated_at:new Date().toISOString()})});
  if(!Array.isArray(data)||data.length!==1||obj(data[0]).user_id!==scope.userId||obj(data[0]).company_id!==scope.companyId||obj(data[0]).job_id!==jobId||obj(data[0]).disposition!==disposition)throw new Error('Load preference not confirmed');
}
export type CommercialAlert = {reason:string; unread:boolean};
export async function readCommercialAlerts(token:string):Promise<Record<string,CommercialAlert>> {
  const inbox=await driverGet('/notifications',token);
  if(!Array.isArray(inbox.notifications))throw new Error('Alert inbox unavailable');
  const notices=new Map(inbox.notifications.map(obj).filter(n=>n.type==='load_alert'&&/^[0-9a-f-]{36}$/i.test(str(n.id))).map(n=>[str(n.id),n]));
  if(!notices.size)return {};
  const config=await getLiveConfig();const url=str(config.supabaseUrl),key=str(config.supabaseAnonKey);
  if(url!=='https://jqxlauexhkonixtjvljw.supabase.co'||!key)throw new Error('Live configuration unavailable');
  const query=new URLSearchParams({select:'id,entity_id,payload,created_at',event_type:'eq.load_alert',entity_type:'eq.job',id:'in.('+[...notices.keys()].join(',')+')',order:'created_at.desc'});
  const response=await fetch(url+'/rest/v1/notification_events?'+query,{headers:{apikey:key,Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('Alert events unavailable');const rows:unknown=await response.json();if(!Array.isArray(rows))throw new Error('Invalid alert events');
  const result:Record<string,CommercialAlert>={}; const labels:Record<string,string>={current_location:'Driver current location',home_outcode:'Home postcode area',future_position:'Future position'};
  for(const raw of rows){const row=obj(raw),notice=notices.get(str(row.id)),id=str(row.entity_id);if(!notice||!id||result[id])continue;const reasons=obj(row.payload).match_reasons;result[id]={reason:Array.isArray(reasons)?reasons.filter((r):r is string=>typeof r==='string').map(r=>labels[r]||r.replaceAll('_',' ')).join(', '):'',unread:notice.read_at==null};}
  return result;
}
export async function readMarketplaceMember(companyId: string, token: string, signal?: AbortSignal): Promise<Json> {
  if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId)) throw new Error('Member identity unavailable');
  const endpoint = (import.meta.env.PROD ? '/api/member-profile/' : '/xdrive-api/member-profile/') + encodeURIComponent(companyId);
  const result = await jsonFetch(endpoint, {headers:{Authorization:'Bearer '+token},signal});
  if (obj(result.member).companyId !== companyId) throw new Error('Member identity could not be verified');
  return result;
}
// Public configuration contains no session credentials. Deduplicate concurrent reads.
let configRequest: Promise<Json> | null = null;
function getLiveConfig(): Promise<Json> {
  if (configRequest) return configRequest;
  const pending = jsonFetch(base + '/mobile/config').finally(() => {
    if (configRequest === pending) configRequest = null;
  });
  configRequest = pending;
  return pending;
}
export async function login(email: string, password: string): Promise<LiveSession> {
  resetLiveSession();
  const loginEpoch = sessionEpoch;
  if (QA_MOCK) { latestSession = { token: 'cx4a-qa-driver-token', refreshToken: 'cx4a-qa-refresh-token', expiresAt: Date.now() + 86400000 }; return latestSession; }
  const config = await getLiveConfig();
  const url = str(config.supabaseUrl);
  const key = str(config.supabaseAnonKey);
  if (url !== 'https://jqxlauexhkonixtjvljw.supabase.co' || !key) throw new Error('LIVE authentication configuration mismatch');
  const auth = await jsonFetch(url + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const token = str(auth.access_token);
  if (!token) throw new Error('No access token returned');
  if (loginEpoch !== sessionEpoch) throw new Error('Session expired. Please sign in again.');
  latestSession = { token, refreshToken: str(auth.refresh_token), expiresAt: Date.now() + (num(auth.expires_in) || 3600) * 1000 };
  return latestSession;
}
let latestSession: LiveSession | null = null;
const renewals = new Map<string, Promise<LiveSession>>();
let sessionEpoch = 0;
let renewedFrom: string | null = null;
export function resetLiveSession(){sessionEpoch++;latestSession=null;renewedFrom=null;renewals.clear();}
export async function renewSession(session: LiveSession, forceRefresh = false): Promise<LiveSession> {
  if (QA_MOCK) { latestSession = { ...session, expiresAt: Date.now() + 86400000 }; return latestSession; }
  const current = latestSession && (latestSession.refreshToken === session.refreshToken || renewedFrom === session.refreshToken) && latestSession.expiresAt > session.expiresAt ? latestSession : session;
  if (!forceRefresh && current.expiresAt > Date.now() + 120000) return current;
  const key=current.refreshToken;
  const existing=renewals.get(key);if(existing)return existing;
  const epoch=sessionEpoch;
  const pending=renewSessionOnce(current).then(next => { if(epoch!==sessionEpoch)throw new Error('Session expired. Please sign in again.');latestSession=next;renewedFrom=key;return next; }).finally(()=>{if(renewals.get(key)===pending)renewals.delete(key);});
  renewals.set(key,pending);return pending;
}
async function renewSessionOnce(session: LiveSession): Promise<LiveSession> {
  if (!session.refreshToken) throw new Error('Session expired. Please sign in again.');
  const config = await getLiveConfig();
  const url = str(config.supabaseUrl);
  const key = str(config.supabaseAnonKey);
  if (url !== 'https://jqxlauexhkonixtjvljw.supabase.co' || !key) throw new Error('LIVE authentication configuration mismatch');
  let auth: Json;
  try {
    auth = await jsonFetch(url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Session renewal failed';
    if (/400|invalid.grant|refresh.token|already.used|session.expired/i.test(message)) throw new Error('Session expired. Please sign in again.');
    throw error;
  }
  const token = str(auth.access_token);
  if (!token) throw new Error('Session renewal failed');
  return {
    token,
    refreshToken: str(auth.refresh_token) || session.refreshToken,
    expiresAt: Date.now() + (num(auth.expires_in) || 3600) * 1000,
  };
}
export async function revokeLiveSession(session: LiveSession): Promise<void> {
  if (QA_MOCK) return;
  const config = await getLiveConfig();
  const url = str(config.supabaseUrl);
  const key = str(config.supabaseAnonKey);
  if (url !== 'https://jqxlauexhkonixtjvljw.supabase.co' || !key) throw new Error('LIVE authentication configuration mismatch');
  const response = await fetch(url + '/auth/v1/logout', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + session.token } });
  if (!response.ok && response.status !== 401) throw new Error('Server session revocation failed (' + response.status + ')');
}
export async function bookingOffersGet(token: string): Promise<Json> {
  return jsonFetch(import.meta.env.PROD ? '/api/booking-offers' : '/xdrive-api/booking-offers', { headers: { Authorization: 'Bearer ' + token } }, 20000);
}
export async function bookingOfferRespond(token: string, offerId: string, action: 'accept' | 'decline'): Promise<Json> {
  return jsonFetch((import.meta.env.PROD ? '/api/booking-offers/' : '/xdrive-api/booking-offers/') + encodeURIComponent(offerId) + '/respond', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
}
export async function driverGet(path: string, token: string, timeoutMs?: number): Promise<Json> {
  if (!token) throw new Error('Driver authentication required');
  return jsonFetch(base + path, { headers: { Authorization: 'Bearer ' + token } }, timeoutMs);
}
/** Profile verification is read-only. Retry transient transport failures once, never access denials. */
export async function verifyDriverProfile(token:string):Promise<Json>{
  try{return await driverGet('/profile',token,20000)}catch(error){
    const message=error instanceof Error?error.message:String(error);
    if(!/did not respond|failed to fetch|networkerror|network request failed|HTTP (502|503|504):/i.test(message))throw error;
    return driverGet('/profile',token,20000);
  }
}
export async function driverPost(path: string, token: string, body: Json): Promise<Json> {
  if (!token) throw new Error('Driver authentication required');
  return jsonFetch(base + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
function commercialSchedule(value: unknown, slot?: unknown): string {
  const raw=str(value); const d=new Date(raw); if(!raw||!Number.isFinite(d.getTime()))return '';
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short',day:'numeric',month:'short'}).formatToParts(d);
  const part=(type:string)=>parts.find(p=>p.type===type)?.value||'';
  const window=str(slot).trim();
  const clock=/^(?:[01]\d|2[0-3]):[0-5]\d\s*[-\u2013]\s*(?:[01]\d|2[0-3]):[0-5]\d$/.test(window)?window:part('hour')+':'+part('minute');
  const zone=part('timeZoneName');
  return clock+' '+(zone==='GMT+0'?'GMT':zone==='GMT+1'?'BST':zone)+' | '+part('day')+' '+part('month');
}
export function mapMarketplace(raw: unknown): LiveJob {
  const r = obj(raw); const member = obj(r.member); const bid = obj(r.myBid);
  const bidAmount = num(bid.amount);
  const status = str(bid.status).toLowerCase();
  return {
    id: str(r.id), from: str(get(r, 'pickup_area', 'pickup_postcode_area')) || 'Collection area',
    to: str(get(r, 'delivery_area', 'delivery_postcode_area')) || 'Delivery area',
    fromOutcode: str(r.pickup_postcode_area), toOutcode: str(r.delivery_postcode_area),
    pickup: dateTime(r.pickup_datetime), delivery: dateTime(r.delivery_datetime),
    pickupDate: date(r.pickup_datetime), deliveryDate: date(r.delivery_datetime), pickupDisplay:commercialSchedule(r.pickup_datetime,r.pickup_time_slot), deliveryDisplay:commercialSchedule(r.delivery_datetime,r.delivery_time_slot),
    vehicle: str(get(r, 'requested_vehicle_label', 'requested_vehicle_type', 'vehicle_type')) || 'Not provided',
    weight: num(r.weight_kg) || 0, items: num(r.no_of_items), packaging: str(r.packaging) || undefined, notes: str(r.public_quote_notes),
    status: 'OPEN', marketplaceListed: true, yourRef: platformJobReference(str(r.id), get(r, 'public_reference', 'publicReference')), company: str(member.name) || 'Marketplace member',
    memberCompanyId: str(member.companyId) || str(r.company_id) || undefined, companyPublicId: str(member.memberId) || undefined, publicMemberPhone: str(member.phone) || undefined, memberSince:str(member.memberSince)||undefined, memberType:str(member.memberType)||undefined, guideAmount:num(r.budget_amount), guideCurrency:str(r.currency)||'GBP', fixedPrice:r.is_fixed_price===true, quoteTransportStatus: str(r.status).toLowerCase() || undefined,
    terms: str(r.payment_terms) || 'Not provided',
    postedAt: str(r.exchange_posted_at) || undefined,
    distanceMiles: num(r.distance_miles), travelMinutes: num(r.distance_minutes),
    marketSearch: {pickupAt:str(r.pickup_datetime),vehicleType:str(get(r,'requested_vehicle_type','vehicle_type')),vehicleLabel:str(r.requested_vehicle_label),cargo:str(r.cargo_type),cargoLabel:str(r.requested_cargo_label),body:str(r.body_type),loadType:str(r.load_type)},
    service: str(get(r,'transport_type','service_mode','jobDescription','loadType')) || 'Not provided',
    ...(bidAmount !== undefined ? { quote: bidAmount, quoteOutcome: status === 'accepted' ? 'AWARDED' as const : status === 'cancelled' || status === 'withdrawn' ? 'CANCELLED' as const : undefined, bidStatus: status, bidId: str(bid.id), quoteEtaMinutes: num(bid.collectWithinMinutes), quoteNotes: str(bid.message) } : {}),
  };
}
function cleanDetails(raw: unknown): { notes: string; simulated: boolean } {
  const source = str(raw).trim();
  if (!source) return { notes: '', simulated: false };
  let detail: Json = {};
  try { detail = obj(JSON.parse(source)); } catch {
    return { notes: source, simulated: /SIMULATED TEST JOB ONLY|NO REAL GOODS|DO NOT DISPATCH/i.test(source) };
  }
  const notes = [detail.publicQuoteNotes, detail.executionInstructions, detail.notes, detail.operationalDetails]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0).join(' | ');
  const simulated = /SIMULATED TEST JOB ONLY|NO REAL GOODS|DO NOT DISPATCH|AUTOMATED PLATFORM TEST/i.test(source);
  return { notes, simulated };
}
export function isSimulatedLiveJob(raw: unknown): boolean {
  const r = obj(raw);
  return cleanDetails(get(r, 'loadDetails', 'load_details')).simulated;
}
const statusMap: Record<string, LiveJob['status']> = {
  allocated: 'ALLOCATED', assigned: 'ALLOCATED', accepted: 'ALLOCATED',
  on_my_way: 'ON_WAY_TO_PICKUP', on_my_way_pickup: 'ON_WAY_TO_PICKUP', on_way_to_pickup: 'ON_WAY_TO_PICKUP',
  on_site_pickup: 'ON_SITE_PICKUP', arrived_pickup: 'ON_SITE_PICKUP',
  loaded: 'LOADED', in_transit: 'ON_WAY_TO_DELIVERY', on_my_way_delivery: 'ON_WAY_TO_DELIVERY', on_way_to_delivery: 'ON_WAY_TO_DELIVERY',
  on_site_delivery: 'ON_SITE_DELIVERY', arrived_delivery: 'ON_SITE_DELIVERY', pod_submitted: 'POD_SUBMITTED',
  delivered: 'DELIVERED', completed: 'DELIVERED', invoiced: 'DELIVERED', paid: 'DELIVERED',
};
function mapAssignedStop(raw: unknown): LiveStop | null {
  const r=obj(raw);
  const id=str(r.id); const type=str(r.type).toLowerCase(); const sequence=num(r.sequence); const address=str(r.address);
  if(!id||(type!=='collection'&&type!=='delivery')||sequence===undefined||!address)return null;
  const rawStatus=str(r.status).toLowerCase();
  const status:LiveStop['status']=['en_route','arrived','completed','cancelled','skipped'].includes(rawStatus)?rawStatus as LiveStop['status']:'pending';
  const handoverRaw=obj(r.handover);
  const stringArray=(value:unknown):string[]=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'&&item.length>0):[];
  const handover:LiveStopHandover|null=Object.keys(handoverRaw).length?{
    version:num(handoverRaw.version),
    capturedAt:str(handoverRaw.capturedAt)||null,
    customerReference:str(handoverRaw.customerReference)||null,
    itemCount:num(handoverRaw.itemCount)??null,
    packaging:str(handoverRaw.packaging)||null,
    weightKg:num(handoverRaw.weightKg)??null,
    etaAt:str(handoverRaw.etaAt)||null,
    etaMinutes:num(handoverRaw.etaMinutes)??null,
    notes:str(handoverRaw.notes)||null,
    recipientName:str(handoverRaw.recipientName)||null,
    leftAt:str(handoverRaw.leftAt)||null,
    deliveryStatus:str(handoverRaw.deliveryStatus)||null,
    deliveredOn:str(handoverRaw.deliveredOn)||null,
    photoPaths:stringArray(handoverRaw.photoPaths),
    documentPaths:stringArray(handoverRaw.documentPaths),
    signaturePath:str(handoverRaw.signaturePath)||null,
    canonicalFinalPod:handoverRaw.canonicalFinalPod===true,
    stopKind:str(handoverRaw.stopKind)||null,
    cancellation:Object.keys(obj(handoverRaw.cancellation)).length?obj(handoverRaw.cancellation):null,
    exception:Object.keys(obj(handoverRaw.exception)).length?obj(handoverRaw.exception):null,
    returnInstruction:Object.keys(obj(handoverRaw.returnInstruction)).length?obj(handoverRaw.returnInstruction):null,
  }:null;
  return {
    id,type:type as LiveStop['type'],sequence,address,status,
    company:str(r.company)||undefined,
    contactPerson:str(r.contactPerson)||undefined,
    contactNotes:str(r.contactNotes)||undefined,
    telephone:str(r.telephone)||undefined,
    timeWindowFrom:str(r.timeWindowFrom)||undefined,
    timeWindowTo:str(r.timeWindowTo)||undefined,
    notes:str(r.notes)||undefined,
    enRouteAt:str(r.enRouteAt)||undefined,
    arrivedAt:str(r.arrivedAt)||undefined,
    completedAt:str(r.completedAt)||undefined,
    cancelledAt:str(r.cancelledAt)||undefined,
    handover,
  };
}
export function mapAssigned(raw: unknown): LiveJob {
  const r = obj(raw); const details = cleanDetails(get(r, 'loadDetails', 'load_details'));
  const canonicalStatus = str(get(r, 'currentStatus', 'current_status', 'lifecycleStatus', 'lifecycle_status', 'status')).toLowerCase();
  const routeStops=Array.isArray(r.stops)?r.stops.map(mapAssignedStop).filter((stop):stop is LiveStop=>Boolean(stop)).sort((a,b)=>a.sequence-b.sequence):[];
  return {
    isTest: r.isTest === true,
    id: str(r.id), from: str(get(r, 'pickupLocation', 'pickup_location', 'pickupPostcode', 'pickup_postcode')) || 'Collection',
    to: str(get(r, 'deliveryLocation', 'delivery_location', 'deliveryPostcode', 'delivery_postcode')) || 'Delivery',
    fromOutcode: extractPublicOutcode(get(r,'pickupPostcodeArea','pickup_postcode_area','pickupPostcode','pickup_postcode')),
    toOutcode: extractPublicOutcode(get(r,'deliveryPostcodeArea','delivery_postcode_area','deliveryPostcode','delivery_postcode')),
    pickup: dateTime(get(r, 'pickupTime', 'pickupDatetime', 'pickup_datetime')),
    delivery: dateTime(get(r, 'deliveryTime', 'deliveryDatetime', 'delivery_datetime')),
    pickupDate: date(get(r, 'pickupTime', 'pickupDatetime', 'pickup_datetime')),
    deliveryDate: date(get(r, 'deliveryTime', 'deliveryDatetime', 'delivery_datetime')),
    vehicle: str(get(r, 'vehicleRequirement', 'vehicleType', 'vehicle_type')) || 'Not provided',
    weight: num(get(r, 'weightKg', 'weight_kg')) || 0,
    items: num(get(r, 'itemCount', 'no_of_items')), packaging: str(r.packaging) || undefined,
    hardCopyPodRequired: /^(required|yes|true|1)$/i.test(str(get(r, 'hardCopyPod', 'hard_copy_pod'))) || get(r, 'hardCopyPodRequired') === true,
    notes: details.notes || str(get(r, 'collectionNotes', 'driverNotes', 'driver_notes')),
    status: statusMap[canonicalStatus] || 'ALLOCATED', backendStatus: canonicalStatus, podRecorded: typeof r.podArchived==='boolean'?r.podArchived:r.podGenerated === true && Boolean(r.deliverySignatureData) && Boolean(str(r.clientSignatureName)), podEvidenceComplete:typeof r.podEvidenceComplete==='boolean'?r.podEvidenceComplete:undefined,
    company: str(get(r, 'companyName', 'clientName', 'client_name')) || 'Customer not provided',
    terms: str(get(r, 'paymentTerms', 'payment_terms')) || 'Not provided',
    postedAt: str(get(r, 'exchangePostedAt', 'exchange_posted_at', 'createdAt', 'created_at', 'updatedAt')) || undefined,
    distanceMiles: num(get(r, 'distanceMiles', 'distance_miles')),
    travelMinutes: num(get(r, 'distanceMinutes', 'distance_minutes')),
    quote: num(get(r, 'agreedRateAmount', 'price')),
    quoteOutcome: 'AWARDED',
    pickupAddress: routeStops.find(stop=>stop.type==='collection')?.address || str(get(r, 'pickupAddress', 'pickup_address', 'pickupLocation', 'pickup_location')),
    deliveryAddress: routeStops.filter(stop=>stop.type==='delivery').at(-1)?.address || str(get(r, 'deliveryAddress', 'delivery_address', 'deliveryLocation', 'delivery_location')),
    customerRef: str(get(r, 'customerReference', 'customer_reference')),
    yourRef: platformJobReference(str(r.id), get(r, 'reference', 'publicReference', 'public_reference')),
    legacyReferences: Array.isArray(r.legacyReferences) ? r.legacyReferences.filter((v): v is string => typeof v === 'string') : [],
    statusHistory: Array.isArray(r.statusHistory) ? r.statusHistory.map(item=>{const e=obj(item);return {status:str(get(e,'status','nextStatus','event','eventType'))||'Status update',at:str(get(e,'at','timestamp','created_at','createdAt','occurred_at')),notes:str(get(e,'notes','message'))};}) : [],
    clientName: str(r.clientName),contactName: str(r.contactName),contactPhone: str(r.contactPhone),
    collectionPhotos: Array.isArray(r.pickupPhotos)?r.pickupPhotos.filter((v):v is string=>typeof v==='string'):[],
    deliveryPhotos: Array.isArray(r.deliveryPhotos)?r.deliveryPhotos.filter((v):v is string=>typeof v==='string'):[],
    podPhotos: Array.isArray(r.podPhotos)?r.podPhotos.filter((v):v is string=>typeof v==='string'):[],
    routeStops,
  };
}
export async function loadLive(token: string): Promise<LiveJob[]> {
  return (await loadLiveWithDiagnostics(token)).jobs;
}
export async function loadLiveWithDiagnostics(token: string, offerData?: Json, includeBidHistory = true, onFeed?: (feed: "marketplace" | "bookings" | "completed", jobs: LiveJob[]) => void, onSettled?: (feed: "marketplace" | "bookings" | "completed", error?: unknown) => void, secondaryReady: Promise<void> = Promise.resolve(), isCurrent: () => boolean = () => true): Promise<{jobs: LiveJob[]; warnings: string[]}> {
  const secondaryGet=(path:string,timeout:number)=>secondaryReady.then(()=>{if(!isCurrent())throw new Error('Refresh superseded');return driverGet(path,token,timeout);});
  const responses = await Promise.allSettled([
    driverGet('/marketplace/loads', token, 10000).then(data => { if(!Array.isArray(data.loads)) throw new Error('Invalid marketplace response'); onFeed?.('marketplace', (Array.isArray(data.loads) ? data.loads : []).map(mapMarketplace).filter(job => Boolean(job.id))); onSettled?.('marketplace'); return data; }).catch(error => { onSettled?.('marketplace', error); throw error; }),
    secondaryGet('/mobile/jobs?scope=bookings&compact=1', 10000).then(data => { if(!Array.isArray(data.jobs)) throw new Error('Invalid bookings response'); onFeed?.('bookings', (Array.isArray(data.jobs) ? data.jobs : []).filter(row => !isSimulatedLiveJob(row)).map(mapAssigned).filter(job => Boolean(job.id))); onSettled?.('bookings'); return data; }).catch(error => { onSettled?.('bookings', error); throw error; }),
    secondaryGet('/mobile/jobs?scope=completed&compact=1', 10000).then(data => { if(!Array.isArray(data.jobs)) throw new Error('Invalid completed response'); onFeed?.('completed', (Array.isArray(data.jobs) ? data.jobs : []).filter(row => !isSimulatedLiveJob(row)).map(mapAssigned).filter(job => Boolean(job.id))); onSettled?.('completed'); return data; }).catch(error => { onSettled?.('completed', error); throw error; }),
    includeBidHistory ? driverGet('/mobile/bids', token, 30000) : Promise.resolve({}),
    Promise.resolve(offerData ?? {}),
  ]);
  const successful = responses.filter((response): response is PromiseFulfilledResult<Json> => response.status === 'fulfilled');
  if (!successful.length) {
    const errors = responses.filter((response): response is PromiseRejectedResult => response.status === 'rejected');
    throw new Error('LIVE data unavailable: ' + errors.map(error => error.reason instanceof Error ? error.reason.message : 'Request failed').join('; '));
  }
  const warnings = responses.flatMap((response, index) => response.status === 'rejected' ? [(['Marketplace loads', 'Active bookings', 'Completed bookings', 'Quote history', 'Booking offers'][index]) + ': ' + (response.reason instanceof Error ? response.reason.message : 'Request failed')] : []);
  const [marketplace, assigned, completed, bids, bookingOffers] = responses.map(response => response.status === 'fulfilled' ? response.value : {}) as Json[];
  const result = new Map<string, LiveJob>();
  for (const row of Array.isArray(marketplace.loads) ? marketplace.loads : []) {
    const job = mapMarketplace(row); if (job.id) result.set(job.id, job);
  }
  for (const source of [assigned, completed]) for (const row of Array.isArray(source.jobs) ? source.jobs : []) {
    if (isSimulatedLiveJob(row)) continue;
    const job = mapAssigned(row); if (job.id) result.set(job.id, job);
  }
    // Fetch the existing authorised quote-history marketplace projection independently of live loads.
  if(includeBidHistory&&Array.isArray(bids.bids)&&bids.bids.length){
    try{const history=await driverGet('/marketplace/loads?view=quote_history',token,15000);if(isCurrent()&&Array.isArray(history.loads))for(const row of history.loads){const j=mapMarketplace(row);if(j.id&&!result.has(j.id))result.set(j.id,{...j,marketplaceListed:false});}}
    catch{warnings.push('Quote transport details could not be refreshed.');}
  }
  const coreJobs=applyPersonalBids([...result.values()], bids);

  return {jobs:offerData?applyBookingOffers(coreJobs,bookingOffers):coreJobs,warnings};
}
export function applyPersonalBids(jobs:LiveJob[], bids:Json):LiveJob[] {
  const result=new Map(jobs.map(job=>[job.id,job]));
  const seen=new Set<string>();
  const history=Array.isArray(bids.bids)?[...bids.bids].sort((a,b)=>(Date.parse(str(obj(b).createdAt))||0)-(Date.parse(str(obj(a).createdAt))||0)):[];
  for (const raw of history) {
    const bid = obj(raw);
    const id = str(bid.jobId);
    const amount = num(bid.amount);
    if (!id || amount === undefined || seen.has(id)) continue;
    seen.add(id);
    const state = str(bid.status).toLowerCase();
    const existing = result.get(id);
    const outcome = ['accepted','awarded'].includes(state) ? 'AWARDED' as const : ['rejected','unsuccessful','declined','lost','expired'].includes(state) ? 'UNSUCCESSFUL' as const : ['cancelled','canceled','withdrawn'].includes(state) ? 'CANCELLED' as const : undefined;
    const quoteFields = { quote: amount, quoteSubmittedAt: str(bid.createdAt), quoteOutcome: outcome,
      bidId: str(bid.id), bidStatus: state, quoteEtaMinutes: num(bid.collectWithinMinutes), quoteNotes: str(bid.message), personalBid: true };
    if (existing) {
      result.set(id, { ...existing, ...quoteFields, acceptanceBlocked: Boolean(existing.acceptanceRequired && existing.offerId && state !== 'submitted') || existing.acceptanceBlocked });
    } else {
      result.set(id, { id, yourRef: platformJobReference(id, get(bid, 'publicReference', 'jobReference')), from: str(bid.pickupLocation) || 'Collection area', to: str(bid.deliveryLocation) || 'Delivery area', fromOutcode: extractPublicOutcode(bid.pickupPostcodeArea), toOutcode: extractPublicOutcode(bid.deliveryPostcodeArea), pickup: dateTime(bid.pickupDatetime), delivery: 'Not provided', vehicle: str(bid.quotedVehicleType) || 'Not provided', weight: 0, notes: '', status: 'OPEN', company: str(bid.clientName) || 'Marketplace member', pickupDate: date(bid.pickupDatetime), ...quoteFields });
    }
  }
  return [...result.values()];
}
export function applyBookingOffers(jobs:LiveJob[], bookingOffers:Json):LiveJob[] {
  const result=new Map(jobs.map(job=>[job.id,job]));
  for (const raw of Array.isArray(bookingOffers.offers) ? bookingOffers.offers : []) {
    const offer = obj(raw);
    const id = str(offer.job_id);
    const state = str(offer.status).toLowerCase();
    if (!id || !['pending', 'accepted'].includes(state)) continue;
    const details = obj(offer.job);
    const existing = result.get(id);
    // An accepted offer is commercial evidence, not the authoritative execution status.
    // Prefer the job's current_status when the assigned-job response is unavailable.
    const executionStatus = str(get(details, 'current_status', 'currentStatus', 'status')).toLowerCase();
    const resolvedExecutionStatus = statusMap[executionStatus];
    const from = str(get(details, 'pickup_location', 'pickup_city', 'pickup_postcode')) || existing?.from || 'Collection';
    const to = str(get(details, 'delivery_location', 'delivery_city', 'delivery_postcode')) || existing?.to || 'Delivery';
    const pending = state === 'pending';
    // Accepted offers without a verified execution status are commercial history, not executable bookings.
    if(!pending && ['cancelled','canceled'].includes(executionStatus)){result.delete(id);continue;}
    if(!pending && !resolvedExecutionStatus){continue;}
    if(pending && ['delivered','completed','cancelled','canceled','invoiced','paid'].includes(executionStatus)){continue;}
    const terminalStatus = resolvedExecutionStatus === 'DELIVERED'||resolvedExecutionStatus === 'POD_SUBMITTED';
    const pickupAt = Date.parse(str(get(details, 'pickup_datetime','pickupDatetime')));
    const offerExpired = pending && Number.isFinite(pickupAt) && pickupAt < Date.now();
    result.set(id, {
      ...existing,
      id, from, to,
      fromOutcode: existing?.fromOutcode || extractPublicOutcode(get(details,'pickup_postcode_area','pickup_postcode','pickupPostcode')),
      toOutcode: existing?.toOutcode || extractPublicOutcode(get(details,'delivery_postcode_area','delivery_postcode','deliveryPostcode')),
      pickup: dateTime(details.pickup_datetime) !== 'Not provided' ? dateTime(details.pickup_datetime) : existing?.pickup || 'Not provided',
      delivery: dateTime(details.delivery_datetime) !== 'Not provided' ? dateTime(details.delivery_datetime) : existing?.delivery || 'Not provided',
      vehicle: str(get(details, 'requested_vehicle_label', 'vehicle_type')) || existing?.vehicle || 'Not provided',
      weight: existing?.weight || num(details.weight_kg) || 0, items: existing?.items ?? num(details.no_of_items), packaging: existing?.packaging || str(details.packaging) || undefined,
      notes: str(offer.public_quote_notes) || existing?.notes || '',
      status: terminalStatus ? resolvedExecutionStatus : existing && existing.status !== 'OPEN' ? existing.status : (resolvedExecutionStatus || 'ALLOCATED'),
      backendStatus: terminalStatus ? executionStatus : existing?.backendStatus || executionStatus,
      company: str(offer.buyer_name) || existing?.company || 'Transport buyer',
      terms: str(details.payment_terms) || existing?.terms || 'Not provided',
      quote: num(offer.quoted_amount) ?? existing?.quote,
      quoteOutcome: 'AWARDED',
      offerId: str(offer.id),
      acceptanceRequired: pending,
      acceptanceBlocked: pending && (offer.acceptance_blocked === true || str(offer.quote_status).toLowerCase() === 'withdrawn' || str(offer.quote_status).toLowerCase() === 'cancelled' || (existing?.personalBid === true && Boolean(existing.bidStatus) && existing.bidStatus !== 'submitted')),
      offerQuoteStatus: str(offer.quote_status),
      offerExpired,
      yourRef: platformJobReference(id, offer.public_reference) || existing?.yourRef || '',
    });
  }
  return [...result.values()];
}

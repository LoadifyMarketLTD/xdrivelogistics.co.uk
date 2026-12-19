import type {WorkspaceDriver} from '../useCompanyWorkspaceData';
export type State='available'|'busy'|'offline'|'unknown';
export function currentAvailability(d:WorkspaceDriver):State {
 const s=(d.availability_status??'').trim().toLowerCase();
 return s==='available'||s==='busy'||s==='offline'?s:'unknown';
}
const localDate=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms).reduce<Record<string,string>>((a,p)=>(a[p.type]=p.value,a),{});
export function dayKey(ms:number){const p=localDate(ms);return p.year+'-'+p.month+'-'+p.day}
export function weekDays(now=Date.now(),offset=0){
 const anchor=new Date(dayKey(now)+'T12:00:00Z'), monday=anchor.getTime()-((anchor.getUTCDay()+6)%7)*86400000+offset*7*86400000;
 return Array.from({length:7},(_,i)=>new Date(monday+i*86400000).toISOString().slice(0,10));
}
export function declaredOnDay(d:Pick<WorkspaceDriver,'future_position'|'future_position_date'|'future_position_until'>,day:string){
 if(!d.future_position?.trim()||!d.future_position_date||!d.future_position_until)return false;
 const start=Date.parse(d.future_position_date),end=Date.parse(d.future_position_until);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>start&&day>=dayKey(start)&&day<=dayKey(end-1);
}

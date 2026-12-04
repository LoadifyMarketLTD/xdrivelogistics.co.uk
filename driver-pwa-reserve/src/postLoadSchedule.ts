export type ScheduleMode = 'At'|'Before'|'By'|'Between'|'ASAP'|'On Time';
export type StopKind = 'collection'|'delivery';
export function scheduleModes(kind:StopKind):ScheduleMode[]{
 return kind==='collection'?['At','Before','Between','ASAP','On Time']:['At','By','Between','ASAP','On Time'];
}
type Input={kind:StopKind;mode:string;start:string;end:string;label:string;primaryPickup?:boolean};
function dateValue(value:string,label:string){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:(00|15|30|45)$/.test(value))throw new Error(label+': choose a valid 15-minute date and time.');
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))throw new Error(label+': invalid date.');
 const pad=(n:number)=>String(n).padStart(2,'0');
 const roundTrip=date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+'T'+pad(date.getHours())+':'+pad(date.getMinutes());
 if(roundTrip!==value)throw new Error(label+': invalid local date or time.');
 return date;
}
export function buildPostingSchedule(input:Input,now=new Date()){
 const {kind,mode,start,end,label,primaryPickup}=input;
 if(!scheduleModes(kind).includes(mode as ScheduleMode))throw new Error(label+': invalid time mode.');
 const m=mode as ScheduleMode;
 if(m==='ASAP'&&!primaryPickup)return {mode:m,dateTime:null,endDateTime:null,slot:'ASAP',windowEnd:undefined};
 const from=dateValue(start,label);
 if(primaryPickup&&from.getTime()<now.getTime())throw new Error(label+': collection time must be in the future.');
 const to=m==='Between'?dateValue(end,label+' end'):null;
 if(to&&(to<=from||end.slice(0,10)!==start.slice(0,10)))throw new Error(label+': choose a later end time on the same day.');
 return {mode:m,dateTime:from.toISOString(),endDateTime:to?.toISOString()??null,slot:m==='ASAP'?'ASAP':m==='Between'?'Between '+start.slice(11)+'-'+end.slice(11):m+' '+start.slice(11),windowEnd:to?end.slice(11):undefined};
}
export function validatePostingOrder(stops:ReturnType<typeof buildPostingSchedule>[]){
 let last=-Infinity;
 for(const stop of stops){if(stop.dateTime===null)continue;const next=Date.parse(stop.dateTime);if(next<last)throw new Error('Route stop times must be in order.');last=next;}
}

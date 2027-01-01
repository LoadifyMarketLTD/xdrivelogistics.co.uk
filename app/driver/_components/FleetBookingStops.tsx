import React from 'react';

export type BookingStopPresentation = {
 id:string; sequence:number; type:string; address:string; status:string;
 company?:string; contactPerson?:string; telephone?:string; contactNotes?:string;
 timeWindowFrom?:string; timeWindowTo?:string; notes?:string;
};
const time = (d:Date) => d.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false});
const day = (d:Date) => d.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short'});
const fullDay = (d:Date) => d.toLocaleDateString('en-GB',{timeZone:'Europe/London',year:'numeric',month:'numeric',day:'numeric'});
const zone = (d:Date) => new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',timeZoneName:'short'}).formatToParts(d).find(p=>p.type==='timeZoneName')?.value?.replace('GMT+1','BST').replace('GMT+0','GMT')||'';
export function bookingStopWindow(from?:string,to?:string) {
 const start=from?new Date(from):null,end=to?new Date(to):null;
 const label=(d:Date)=>time(d)+' '+zone(d)+' | '+day(d);
 if(!start||!Number.isFinite(start.getTime()))return end&&Number.isFinite(end.getTime())?'Until '+label(end):'Not supplied';
 if(!end||!Number.isFinite(end.getTime()))return label(start);
 if(fullDay(start)===fullDay(end)&&zone(start)===zone(end))return time(start)+' - '+label(end);
 return label(start)+' - '+label(end);
}
export function orderedBookingStops(stops:BookingStopPresentation[]) {
 const ordered=[...stops].sort((a,b)=>a.sequence-b.sequence);
 return ordered.length>=2&&ordered[0].type==='collection'&&ordered.at(-1)?.type==='delivery'&&new Set(ordered.map(s=>s.id)).size===ordered.length&&ordered.every((s,i)=>s.sequence===i+1&&['collection','delivery'].includes(s.type))?ordered:null;
}
function Fact({label,value}:{label:string;value:React.ReactNode}) {return <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-2 sm:gap-3"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-sm font-medium">{value}</dd></div>}
export default function FleetBookingStops({stops}:{stops:BookingStopPresentation[]}) {
 const ordered=orderedBookingStops(stops);
 if(!ordered)return <p role="status">Complete stop details could not be verified. Refresh the booking.</p>;
 return <div data-hercules-booking-stops className="grid min-w-0 gap-3 md:grid-cols-2">{ordered.map((s,i)=><section data-hercules-booking-stop className="min-w-0 space-y-3 rounded-lg border p-3" key={s.id}>
 <h3 className="text-sm font-semibold">{i===0?'Pickup Details':i===ordered.length-1?'Final Delivery Details':'Additional Stop '+i+' - '+(s.type==='collection'?'Pickup':'Delivery')+' Details'}</h3>
 <FleetStopFacts stop={s} timeLabel={i===0?'Ready on':i===ordered.length-1?'Delivery on':'Time'}/>
 </section>)}</div>;
}

export function FleetStopFacts({stop:s,timeLabel="Time"}:{stop:BookingStopPresentation;timeLabel?:string}) {return <dl data-hercules-stop-facts className="min-w-0 space-y-2">
 <Fact label={timeLabel} value={bookingStopWindow(s.timeWindowFrom,s.timeWindowTo)}/>
 {s.company&&<Fact label="Company" value={s.company}/>}
 {s.contactPerson&&<Fact label="Contact" value={s.contactPerson}/>}
 {s.contactNotes&&<Fact label="Contact notes" value={s.contactNotes}/>}
 {s.telephone&&<Fact label="Phone" value={/^\+?[0-9 ()-]{7,25}$/.test(s.telephone)?<a href={'tel:'+s.telephone.replace(/[ ()-]/g,'')}>{s.telephone}</a>:s.telephone}/>}
 <Fact label="Address" value={s.address||'Not supplied'}/>
 {s.notes&&<Fact label="Instructions" value={s.notes}/>}
</dl>;}

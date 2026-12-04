export function formatBookingWindow(start?:string|null,end?:string|null,fallback=''): string {
  if(!start)return end?'Until '+formatBookingWindow(end,undefined,''):fallback||'Not supplied';
  const date=new Date(start);
  if(!/^\d{4}-\d{2}-\d{2}T/.test(start)||!Number.isFinite(date.getTime()))return [start,end].filter(Boolean).join(' - ');
  const time=(d:Date)=>d.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false});
  const day=(d:Date)=>d.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'2-digit',month:'2-digit',year:'numeric'});
  const until=end?new Date(end):null;
  const zone=(d:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',timeZoneName:'short'}).formatToParts(d).find(p=>p.type==='timeZoneName')?.value?.replace('GMT+1','BST').replace('GMT+0','GMT')||'';
  const label=(d:Date)=>time(d)+' '+zone(d)+' | '+d.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short'});
  if(!until||!Number.isFinite(until.getTime()))return label(date);
  if(day(until)===day(date)&&zone(until)===zone(date))return time(date)+' - '+label(until);
  return label(date)+' - '+label(until);
}

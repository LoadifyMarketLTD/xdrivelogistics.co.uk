'use client';
import HerculesDiary from './hercules/diary';
import type {CalendarBooking} from './companyAdminDiaryCalendarModel';
/** Retain the historical adapter path without a separate calendar renderer. */
export default function CompanyAdminDiaryCalendar({jobs,onOpen,initialDay}:{jobs:CalendarBooking[];onOpen:(id:string)=>void;initialDay?:string}){
 return <HerculesDiary jobs={jobs} onOpen={onOpen} initialDay={initialDay}/>;
}
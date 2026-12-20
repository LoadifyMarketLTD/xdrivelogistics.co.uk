import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildDiaryCsv, buildDiaryPdf, safeExportCell } from '../app/components/workspace/hercules/original/adapters/diary-export';
import HerculesDiary from '../app/components/workspace/hercules/diary';
import { diaryConflicts, diaryCsv, diaryDays, diarySchedule, matchesDiary, moveDiary, type DiaryBooking } from '../app/components/workspace/hercules/diary-model';

const job = (id: string, overrides: Partial<DiaryBooking> = {}): DiaryBooking => ({
  id, booking_reference: id, status: 'allocated', assigned_driver_id: 'driver-a',
  pickup_datetime: '2026-12-07T09:00:00Z', delivery_datetime: '2026-12-07T11:00:00Z',
  pickup_location: 'London', delivery_location: 'Bristol', ...overrides
});
describe('Hercules Diary source structure and real schedule contract', () => {
  it('provides Monday-first day/week/month layouts and correct boundary navigation', () => {
    expect(diaryDays('2026-12-10','day')).toEqual(['2026-12-10']);
    expect(diaryDays('2026-12-10','week')).toEqual(['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13']);
    expect(diaryDays('2026-12-10','month')).toHaveLength(42);
    expect(moveDiary('2026-12-31','month',1)).toBe('2027-01-01');
    expect(moveDiary('2026-12-30','week',1)).toBe('2027-01-06');
  });
  it('counts a booking once while displaying both operational events; never fabricates dates', () => {
    const result = diarySchedule([job('a'),job('b',{pickup_datetime:null,delivery_datetime:'invalid'}),job('outside',{pickup_datetime:'2026-12-20T09:00:00Z',delivery_datetime:null})],diaryDays('2026-12-10','week'));
    expect(result.visible.map(e=>e.kind)).toEqual(['Collection','Delivery']);
    expect(result.bookingCount).toBe(1);
    expect(result.unscheduled.map(j=>j.id)).toEqual(['b']);
  });
  it('flags only overlaps of active records with a known shared asset; not adjacency or identical booking', () => {
    const a=job('a'), b=job('b',{pickup_datetime:'2026-12-07T10:55:00Z',delivery_datetime:'2026-12-07T12:00:00Z'});
    const adjacent=job('adjacent',{pickup_datetime:'2026-12-07T12:00:00Z',delivery_datetime:'2026-12-07T13:00:00Z'});
    const other=job('other',{assigned_driver_id:'driver-b'}), closed=job('closed',{status:'completed'}), unknown=job('unknown',{assigned_driver_id:null});
    expect([...diaryConflicts([a,b,adjacent,other,closed,unknown]).keys()].sort()).toEqual(['a','b']);
    expect(diaryConflicts([a,a]).size).toBe(0);
    const vehicle=diaryConflicts([job('v1',{vehicle_id:'v',assigned_driver_id:'a'}),job('v2',{vehicle_id:'v',assigned_driver_id:'b'})]);
    expect([...vehicle.get('v1')!]).toEqual(['Vehicle overlap']);
  });
  it('uses canonical lifecycle and searches only supplied authorisation-scoped records', () => {
    const j=job('a',{current_status:'in_transit'});const conflicts=new Map<string,unknown>();
    expect(matchesDiary(j,'live','driver-a','bristol',conflicts)).toBe(true);
    expect(matchesDiary(j,'done','all','',conflicts)).toBe(false);
    expect(matchesDiary(j,'all','different-driver','',conflicts)).toBe(false);
    expect(matchesDiary(j,'all','all','nonexistent',conflicts)).toBe(false);
  });
  it('exports only visible schedule data and neutralises spreadsheet formulas', () => {
    const csv=diaryCsv(diarySchedule([job('=SUM(1,2)',{pickup_location:'A "quoted" road'})],['2026-12-07']).visible);
    expect(csv).toContain("'=SUM(1,2)");
    expect(csv).toContain('A ""quoted"" road');
    expect(csv).not.toContain('driver-a');
    expect(csv).toContain('Collection');
    expect(csv).toContain('Delivery');
  });
  it('renders the original page hierarchy, toolbar, calendar cards and zero states', () => {
    const html=renderToStaticMarkup(<HerculesDiary jobs={[job('real-a')]} onOpen={vi.fn()} initialDay="2026-12-10"/>);
    for(const text of ['data-hercules-diary','Diary','Calendar view','Previous week','Next week','Search calendar','Export diary','London','Bristol','real-a','Collection','Delivery','grid min-w-[980px] grid-cols-7'])expect(html).toContain(text);
    expect(html).not.toContain('Convex');
    const empty=renderToStaticMarkup(<HerculesDiary jobs={[]} onOpen={vi.fn()} initialDay="2026-12-10"/>);
    expect(empty).toContain('0 bookings');expect(empty).toContain('Nothing booked');
  });
  it('is mounted in the actual operations, broker, customer and driver Diary routes, not a fixture', () => {
    for(const path of ['app/components/workspace/OperationsDiaryPage.tsx','app/broker/diary/page.tsx','app/customer/diary/page.tsx','app/driver/history/page.tsx']){
      const source=readFileSync(path,'utf8');
      expect(source).toContain('<HerculesDiary');expect(source).toContain('onOpen=');expect(source).toContain('CompanyJobSheetPanel');
    }
    expect(readFileSync('app/admin/diary/page.tsx','utf8')).toContain('<OperationsDiaryPage');
  });
  it('exports actual authorised visible rows with safe CSV and a real paginated PDF', async () => {
    const table={filename:'diary',title:'Diary',header:['Reference','Location'],rows:[['  =SUM(1,2)','A "quoted" road']]};
    expect(safeExportCell('  =SUM(1,2)')).toBe("'  =SUM(1,2)");
    expect(buildDiaryCsv(table)).toContain("'  =SUM(1,2)");
    expect(buildDiaryCsv(table)).toContain('A ""quoted"" road');
    const pdf=await PDFDocument.load(await buildDiaryPdf({...table,rows:Array.from({length:80},(_,i)=>['JOB-'+i,'London'])}));
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });
  it('mounts the transferred original route and the original three-format export menu', () => {
    expect(readFileSync('app/components/workspace/hercules/diary.tsx','utf8')).toContain('original/routes/_app/diary');
    const menu=readFileSync('app/components/workspace/hercules/original/components/export-menu.tsx','utf8');
    for(const format of ['csv','xlsx','pdf'])expect(menu).toContain(format);
  });
});

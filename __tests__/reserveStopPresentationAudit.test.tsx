import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import BookingStatusTimeline from '../driver-pwa-reserve/src/BookingStatusTimeline';
import {formatBookingWindow} from '../driver-pwa-reserve/src/bookingStopPresentation';
import type {LiveJob} from '../driver-pwa-reserve/src/liveApi';
describe('CX Fleet stop presentation audit',()=>{
 it('retains original transition and undo records in full activity log',()=>{
  const job={status:'ALLOCATED',statusHistory:[{status:'accepted',at:'2026-12-04T08:00:00Z'},{status:'on_my_way',at:'2026-12-04T08:10:00Z'},{status:'accepted',at:'2026-12-04T08:20:00Z',notes:'Undo on_my_way'}]} as LiveJob;
  const html=renderToStaticMarkup(<BookingStatusTimeline job={job}/>);
  expect(html).toContain('Full activity log (3 recorded events)');
  const audit=html.split('Full activity log')[1];
  expect(audit).toContain('Undo on_my_way');
  expect(audit).toContain('On My Way to Pickup');
  expect(audit.indexOf('Undo on_my_way')).toBeLessThan(audit.indexOf('On My Way to Pickup'));
 });
 it('uses independent time window and preserves end-only timing',()=>{
 expect(formatBookingWindow('2026-12-04T09:00:00Z','2026-12-04T09:30:00Z')).toBe('09:00 - 09:30 GMT | 4 Dec');
 expect(formatBookingWindow(undefined,'2026-12-04T09:30:00Z')).toBe('Until 09:30 GMT | 4 Dec');
 expect(formatBookingWindow()).toBe('Not supplied');
 });
});

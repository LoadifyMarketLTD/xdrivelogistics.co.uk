import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import FleetBookingStops,{FleetStopFacts,bookingStopWindow,orderedBookingStops,type BookingStopPresentation} from '../app/driver/_components/FleetBookingStops';
const stops:BookingStopPresentation[]=[
{id:'a',sequence:1,type:'collection',address:'Collection address',status:'completed',company:'Pickup company'},
{id:'b',sequence:2,type:'delivery',address:'Middle address',status:'pending',company:'Middle company',contactPerson:'Middle contact',telephone:'01234 567890',timeWindowFrom:'2026-12-04T09:00:00Z',timeWindowTo:'2026-12-04T09:30:00Z'},
{id:'c',sequence:3,type:'delivery',address:'Second middle address',status:'pending'},
{id:'d',sequence:4,type:'delivery',address:'Final address',status:'pending',timeWindowFrom:'2026-12-04T12:00:00Z',timeWindowTo:'2026-12-04T12:30:00Z'}
];
describe('CX Fleet booking stop presentation',()=>{
 it('renders all independent stops in sequence without copying final appointment',()=>{
 const html=renderToStaticMarkup(<FleetBookingStops stops={[...stops].reverse()}/>);
 expect(html).toContain('data-hercules-booking-stops');
 expect(html).toContain('<dl');expect(html).toContain('<dt');expect(html).toContain('<dd');
 expect(html).not.toContain('xd-fleet-booking-fact');
 expect(html).toContain('Additional Stop 1 - Delivery Details');
 expect(html).toContain('Additional Stop 2 - Delivery Details');
 expect(html).toContain('Final Delivery Details');
 expect(html).toContain('09:00 - 09:30 GMT | 4 Dec');
 expect(html).toContain('12:00 - 12:30 GMT | 4 Dec');
 expect(html).toContain('tel:01234567890');
 const middle=html.split('Additional Stop 2 - Delivery Details')[1].split('Final Delivery Details')[0];
 expect(middle).toContain('Not supplied');
 expect(middle).not.toContain('12:00');
 expect(middle).not.toContain('Middle company');
 });
 it('current stop exposes only the selected contact and time',()=>{
 const html=renderToStaticMarkup(<FleetStopFacts stop={stops[1]}/>);
 expect(html).toContain('Middle company');
 expect(html).toContain('09:00 - 09:30 GMT | 4 Dec');
 expect(html).not.toContain('Final address');
 });
 it('rejects duplicate IDs and invalid sequence',()=>{
 expect(orderedBookingStops([...stops,{...stops[1],sequence:5}])).toBeNull();
 expect(orderedBookingStops([stops[0],stops[3]])).toBeNull();
 expect(renderToStaticMarkup(<FleetBookingStops stops={[stops[0]]}/>)).toContain('could not be verified');
 });
 it('preserves independent UK schedule across midnight and daylight savings',()=>{
 expect(bookingStopWindow('2026-12-04T23:00:00Z','2026-12-05T01:00:00Z')).toBe('23:00 GMT | 4 Dec - 01:00 GMT | 5 Dec');
 expect(bookingStopWindow('2026-07-04T09:00:00Z','2026-07-04T09:30:00Z')).toBe('10:00 - 10:30 BST | 4 Jul');
 expect(bookingStopWindow()).toBe('Not supplied');
 });
});

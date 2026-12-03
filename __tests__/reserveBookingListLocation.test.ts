import {describe,it,expect} from 'vitest';
import {bookingListLabel,routeLabel} from '../driver-pwa-reserve/src/routeLabel';
describe('authorized booking list compact geometry',()=>{
 it('shows city and one full postcode without repeated street address',()=>{
  expect(bookingListLabel('ICOTHERM ROOF SYSTEMS LUMEN HOUSE, STANCLIFFE STREET, BLACKBURN, BB2 2RP, BB2 2RP','BB2')).toBe('BLACKBURN, BB2 2RP');
  expect(bookingListLabel('14 Victoria Avenue, Derby, DE72 3PL','DE72')).toBe('Derby, DE72 3PL');
 });
 it('does not invent city or postcode',()=>{
  expect(bookingListLabel('Princess Street, Blackburn, BB2 2RP','BB2')).toBe('Blackburn, BB2 2RP');
  expect(bookingListLabel('WA11','WA11')).toBe('WA11');
  expect(bookingListLabel('Manchester')).toBe('Manchester');
 });
 it('leaves public route label behavior unchanged',()=>{
  expect(routeLabel('Burnley','BB10')).toBe('Burnley, BB10');
 });
});

import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CorporateDashboard from '../app/corporate-customer/_components/CorporateDashboard';
describe('Corporate dashboard transport data', () => {
 it('renders supplied transport request and status', () => {
 const html=renderToStaticMarkup(createElement(CorporateDashboard,{requests:[{id:'test-1',collection_address:'Feltham',delivery_address:'Uddingston',status:'requested',created_at:'2026-12-16T00:00:00Z'}]}));
 expect(html).toContain('Feltham'); expect(html).toContain('Uddingston'); expect(html).toContain('requested');
 });
 it('renders an empty state without fabricated requests', () => {
 const html=renderToStaticMarkup(createElement(CorporateDashboard,{requests:[]})); expect(html).toContain('No transport requests.'); expect(html).not.toContain('Feltham');
 });
});

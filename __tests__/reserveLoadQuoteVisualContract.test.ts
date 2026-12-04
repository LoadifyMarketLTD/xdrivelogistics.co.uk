import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe,it,expect} from 'vitest';
const source=readFileSync(join(process.cwd(),'driver-pwa-reserve/src/ReserveApp.tsx'),'utf8');
const css=readFileSync(join(process.cwd(),'driver-pwa-reserve/src/ReserveApp.css'),'utf8');
const detail=readFileSync('driver-pwa-reserve/src/LoadDetails036.tsx','utf8');
const quote=readFileSync('driver-pwa-reserve/src/QuoteNow036.tsx','utf8');
const master=readFileSync('driver-pwa-reserve/src/MobileCommercial.css','utf8');
describe('Driver PWA load detail and quote visual parity',()=>{
 it('preserves original Loads listing card and primary actions',()=>{
  expect(source).toContain('function card(j:LiveJob');
  expect(source).toContain("open(j,tab==='Loads'?'details':'quoteDetails')");
  expect(source).toContain("e.key==='Enter'||e.key===' '");
  expect(source).not.toContain('rv-load-details-action');
  expect(source).toContain('rv-quote-now-action');
  expect(source).toContain("tab==='Loads'?'Load Details for '");
  expect(source).toContain("open(j,'quote')");
 });
 it('renders commercial and operational data in a dedicated compact load detail',()=>{
  expect(detail).toContain("'xd036-detail'+(loadMaster?' xd-load-details-master':'')");
  expect(detail).toContain('label="Vehicle"');
  expect(detail).toContain('>Notes</h2>');
  expect(quote.indexOf('className="xd036-total"')).toBeLessThan(quote.indexOf('className="xd036-card xd036-notes-card"'));
  expect(detail).toContain('Payment terms');
  expect(source).toContain("openMap(job,'details')");
  expect(detail).toContain('props.notes?.trim()');
 });
 it('keeps the authenticated quote submit/edit endpoint and amounts intact',()=>{
  expect(quote).toContain('className="xd036-quote"');
  expect(quote).toContain('inputMode="decimal"');
  expect(source).toContain('aria-label="Your total quote in GBP"');
  expect(source).toContain("driverPost('/mobile/bids'");
  expect(source).toContain("driverPost('/mobile/bids/'+encodeURIComponent(job.bidId!)");
  expect(source).toContain('collectWithinMinutes:minutes');
  expect(source).toContain('message:quoteNotes.trim()');
  expect(quote).toContain('disabled={!validBase||props.busy}');
  expect(quote).toContain('extras.length>=5');
  expect(source).toContain('additionalExtrasGbp:extrasTotal');
 });
 it('scopes styles to detail and quote, not the Loads card list or site header',()=>{
  expect(master).toContain('.rv-shell .rv-main.xd-mobile-commercial');
  expect(css).toContain('.rv-load-overview');
  expect(css).toContain('.rv-load-quote-form');
  expect(css).toContain('.rv-load-money-input');
 });
});

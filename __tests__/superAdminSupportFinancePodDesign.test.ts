import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync('app/super-admin/'+p,'utf8');
const invoice=read('finance/invoices/[invoiceId]/page.tsx');
const pod=read('operations/pods/[jobId]/page.tsx');
const support=['tickets','complaints','disputes'].map(p=>read('support/'+p+'/page.tsx'));
describe('XD-TYPO-003 support and evidence detail design',()=>{
 it('keeps detail controls and text at approved semantic sizes',()=>{
  for(const source of [invoice,pod]){
   expect(source).not.toMatch(/fontSize:\s*(?:[0-9]|1[01])(?:\.\d+)?\b/);
   expect(source).not.toMatch(/fontWeight:\s*(?:[89]\d\d|7[1-9]\d)\b/);
   expect(source).toContain('fontSize: 24');
   expect(source).toContain('<OriginalTextarea');
   expect(source).toContain('<OriginalButton size="lg"');
   expect(source).not.toContain('var(--sa-type-');
   expect(source).toContain('minHeight: 44');
   expect(source).toContain('minmax(min(100%,');
  }
 });
 it('distinguishes financial values from counts and descriptive fields',()=>{
  expect(invoice).toContain('<Stat kind="financial" label="Invoice amount"');
  expect(invoice).toContain('<Stat kind="financial" label="Ledger paid"');
  expect(invoice).toContain("fontSize: kind === 'financial' ? 24 : kind === 'count' ? 32 : 16");
  expect(pod).toContain('<Stat kind="count" label="Delivery photos"');
  expect(pod).toContain("fontSize: kind === 'count' ? 32 : 16");
  for(const source of [invoice,pod]) expect(source).toContain("fontVariantNumeric: 'tabular-nums'");
 });
 it('removes superseded support palette and retains review evidence semantics',()=>{
  for(const source of support)expect(source).not.toMatch(/#(?:475467|667085|D92D20|B42318|168553|9A6700)\b/i);
  expect(support[1]).toContain('row.rating != null && row.rating > 2 && row.rating <= 3');
  expect(support[1]).toContain('All reviews');
 });
});
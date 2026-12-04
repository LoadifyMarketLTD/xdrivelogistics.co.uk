import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync('app/super-admin/'+p+'/page.tsx','utf8');
const routes=['xdrive-logistics','fleet/return-journeys','finance/subscriptions','settings/legal-agreements','companies/memberships','companies','marketplace','companies/buyer-risk','settings/global','companies/brokers','finance/stripe-webhooks','settings/roles-permissions','settings/feature-flags'];
describe('XD-TYPO-003 business and settings surfaces',()=>{
 it('removes explicit undersized text and superseded colours from the selected pages',()=>{
  for(const route of routes){
   const s=read(route);
   expect(s,route).not.toMatch(/fontSize:\s*(?:[0-9]|1[01])(?:\.\d+)?\b/);
   expect(s,route).not.toMatch(/#(?:667085|D92D20|168553|EEF4FF|EEF2F6)\b/i);
  }
 });
 it('uses semantic business enquiry roles and responsive layout',()=>{
  const s=read('xdrive-logistics');
  for(const role of ['page-title','display-kpi','section-title','table-header','table-body','form-input','primary-button','secondary-button']) expect(s).toContain('var(--sa-type-'+role+')');
  expect(s).toContain('minmax(min(100%,180px),1fr)');
  expect(s).toContain('minHeight: 44');
  expect(s).toContain("action: 'convert_to_job'");
  expect(s).toContain('canConvert');
 });
 it('preserves mandatory audited settings reasons and responsive field layout',()=>{
  for(const route of ['settings/global','settings/feature-flags']){
   const s=read(route);
   expect(s).toContain("reason.trim().length<5");
   expect(s).toContain("method: 'PATCH'");
   expect(s).toContain('minmax(min(100%,');
  }
 });
});
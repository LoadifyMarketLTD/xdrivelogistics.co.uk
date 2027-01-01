import { describe,it,expect } from 'vitest';
import fs from 'node:fs';
import postcss from 'postcss';
const css=fs.readFileSync('app/globals.css','utf8');
describe('Hercules sole visual authority isolation',()=>{
 it('isolates every handwritten legacy visual rule outside the authenticated shell, except invoice print and keyframes',()=>{
   const root=postcss.parse(css);let scoped=0;root.walkRules(rule=>{
      let p: import('postcss').Rule['parent'] | import('postcss').Root['parent'] = rule.parent;let keyframes=false,print=false;while(p){if(p.type==='atrule'&&/keyframes$/i.test(p.name))keyframes=true;if(p.type==='atrule'&&p.name==='media'&&/^print\b/.test(p.params))print=true;p=p.parent;}
      if(keyframes)return;
      if(print){expect(rule.selector).toMatch(/invoice-print-area/);return;}
      for(const selector of rule.selectors){expect(selector).toContain(':not(:has([data-hercules-workspace-shell="true"]))');scoped++;}
   });expect(scoped).toBeGreaterThan(60);
 });
 it('removes dead legacy style/renderer authorities from active tree',()=>{
  for(const file of ["app/components/workspace/role-settings-workspace.css","app/driver/freight-vision/freight-vision-readability.css","app/driver/loads/[id]/fleet-load-detail.css","app/components/workspace/OwnerMemberProfile.module.css","app/components/workspace/InvoiceProMasterFrame.tsx","app/components/workspace/InvoiceProFinance.module.css"])expect(fs.existsSync(file)).toBe(false);
 });
});

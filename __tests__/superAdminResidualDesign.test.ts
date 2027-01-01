import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync('app/super-admin/'+p,'utf8');
function luminance(hex:string){
 const rgb=hex.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
describe('XD-TYPO-003 residual presentation safeguards',()=>{
 it('preserves readable semantic warning and error combinations',()=>{
  for(const [a,b] of [['#0A234F','#F59E0B'],['#C62828','#FFFFFF'],['#1F7A3D','#FFFFFF'],['#4B5563','#FFFFFF'],['#0B2F6B','#F59E0B']])expect(contrast(a,b)).toBeGreaterThanOrEqual(4.5);
  expect(read('compliance/expiries/page.tsx')).toContain("row.expires_soon ? '#F59E0B' : 'transparent'");
  expect(read('notifications/_lib/notificationsPage.tsx')).toContain('Warning:"warning"');
  const badge=readFileSync('app/components/workspace/hercules/original/components/status-badge.tsx','utf8');
  expect(badge).toContain('bg-[#F59E0B]/12 text-[#8A5A00] ring-[#F59E0B]/40');
  expect(badge).toContain('bg-[#C62828]/10 text-[#C62828] ring-[#C62828]/25');
  const originalCss=readFileSync('app/components/workspace/hercules/original/hercules-source-scoped.css','utf8');
  for(const token of ['#f59e0b','#8a5a00','#c62828'])expect(originalCss.toLowerCase()).toContain(token);
  expect(contrast('#8A5A00','#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  expect(contrast('#C62828','#FFFFFF')).toBeGreaterThanOrEqual(4.5);
 });
 it('keeps governed confirmation accessible and does not change reason requirements',()=>{
  const s=read('_components/ActionConfirmModal.tsx');
  expect(s).toContain('reason.trim().length<5');
  expect(s).toContain('onConfirm(reason.trim())');
  expect(s).toContain("minHeight:'44px'");
  expect(s).toContain('fontSize: 18');
  expect(s).toContain('aria-invalid=');
  expect(s).toContain('variant={danger ? "danger" : "default"}');
  expect(s).toContain("maxHeight:'calc(100dvh - 48px)'");
 });
 it('uses table typography rather than shrinking finance references',()=>{
  for(const route of ['fees','invoices','payments']){
   const s=read('finance/'+route+'/page.tsx');
   expect(s).not.toMatch(/fontSize:\s*['"]0\.7\d*rem/);
   expect(s).toContain('fontSize: 14');
   expect(s).not.toContain('var(--sa-type-');
  }
 });
});
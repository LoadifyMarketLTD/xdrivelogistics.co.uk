import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync('app/super-admin/'+p,'utf8');
function luminance(hex:string){
 const rgb=hex.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
// Exact CSS OKLCH -> linear sRGB conversion for actual Tailwind 4.3.3 palette.
function oklchLuminance(L:number,C:number,H:number) {
 const radians=H*Math.PI/180,a=C*Math.cos(radians),b=C*Math.sin(radians);
 const l=(L+0.3963377774*a+0.2158037573*b)**3,m=(L-0.1055613458*a-0.0638541728*b)**3,s=(L-0.0894841775*a-1.2914855480*b)**3;
 const clamp=(v:number)=>Math.max(0,Math.min(1,v));
 const r=clamp(4.0767416621*l-3.3077115913*m+0.2309699292*s),g=clamp(-1.2684380046*l+2.6097574011*m-0.3413193965*s),blue=clamp(-0.0041960863*l-0.7034186147*m+1.7076147010*s);
 return r*.2126+g*.7152+blue*.0722;
}
function oklchContrast(a:[number,number,number],b:[number,number,number]){const x=oklchLuminance(...a),y=oklchLuminance(...b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
describe('XD-TYPO-003 residual presentation safeguards',()=>{
 it('preserves readable semantic warning and error combinations',()=>{
  for(const [a,b] of [['#0A234F','#F59E0B'],['#C62828','#FFFFFF'],['#1F7A3D','#FFFFFF'],['#4B5563','#FFFFFF'],['#0B2F6B','#F59E0B']])expect(contrast(a,b)).toBeGreaterThanOrEqual(4.5);
  expect(read('compliance/expiries/page.tsx')).toContain("row.expires_soon ? '#F59E0B' : 'transparent'");
  expect(read('notifications/_lib/notificationsPage.tsx')).toContain('Warning:"warning"');
  const badge=readFileSync('app/components/workspace/hercules/original/components/status-badge.tsx','utf8');
  expect(badge).toContain('bg-amber-50 text-amber-800 ring-amber-600/25');
  expect(badge).toContain('bg-red-50 text-red-700 ring-red-600/20');
  const originalCss=readFileSync('app/components/workspace/hercules/original/hercules-source-scoped.css','utf8');
  for(const token of ['--color-amber-50: oklch(98.7% 0.022 95.277)','--color-amber-800: oklch(47.3% 0.137 46.201)','--color-red-50: oklch(97.1% 0.013 17.38)','--color-red-700: oklch(50.5% 0.213 27.518)'])expect(originalCss).toContain(token);
  expect(oklchContrast([.987,.022,95.277],[.473,.137,46.201])).toBeGreaterThanOrEqual(4.5);
  expect(oklchContrast([.971,.013,17.38],[.505,.213,27.518])).toBeGreaterThanOrEqual(4.5);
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
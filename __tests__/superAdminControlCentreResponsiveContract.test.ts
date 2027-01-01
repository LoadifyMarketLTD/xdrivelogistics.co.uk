import fs from 'node:fs';
import path from 'node:path';
const source=(p:string)=>fs.readFileSync(path.join(process.cwd(),p),'utf8');
const page=source('app/super-admin/operations/control-centre/page.tsx');
const a11y=source('app/components/workspace/hercules/original-workspace-accessibility.css');
const button=source('app/components/workspace/hercules/original/components/ui/button.tsx');
const input=source('app/components/workspace/hercules/original/components/ui/input.tsx');
const select=source('app/components/workspace/hercules/original/components/ui/native-select.tsx');
describe('Original Super Admin Control Centre responsive interaction contract',()=>{
 it('uses original controls and 44px touch targets, including explicit action and footer links',()=>{
  expect(page).toContain('<NativeSelect');expect(page).toContain('<Input');expect(page).toContain('size="lg"');
  expect(page).toContain('buttonVariants({variant:"outline",size:"lg",className:"min-h-11"})');
  expect(page).toContain('buttonVariants({variant:"link",size:"lg",className:"min-h-11"})');
  expect(a11y).toContain('@media (pointer: coarse)');expect(a11y).toContain('min-block-size: 44px');
  expect(a11y).toContain('input[data-slot="input"]');expect(a11y).toContain('select[data-slot="native-select"]');
  expect(button).toContain('h-10');
  expect(page).toContain('className="min-h-11"');
  expect(page).toContain('style={{minHeight:44}}');
 });
 it('uses keyboard-visible original focus rings',()=>{
  for(const component of [button,input,select])expect(component).toContain('focus-visible:ring-3');
  expect(page).toContain('focus-visible:ring-2');
 });
 it('keeps job, driver and vehicle grids one-column by default at phone widths',()=>{
  expect(page).toContain('grid gap-3 md:grid-cols-2 xl:grid-cols-3');
  expect(page).toContain('grid gap-3 sm:grid-cols-2 xl:grid-cols-4');
  expect(page).not.toContain('page.module.css');
 });
});

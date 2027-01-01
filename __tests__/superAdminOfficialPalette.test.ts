import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {Button} from '../app/components/workspace/hercules/original/components/ui/button';

const read=(p:string)=>readFileSync(p,'utf8');
const brand=JSON.parse(read('public/brand/xdrive-colour-system-v1.json').replace(/^\uFEFF/,''));
const css=read('public/brand/xdrive-colour-system-v1.css');
describe('Official XDrive brand tokens in Original Hercules governance',()=>{
  it('preserves the eighteen approved brand colors in the shared source, not a legacy Super Admin stylesheet',()=>{
    const expected=['#0A234F','#0B2F6B','#0E3FA9','#1D57D8','#F5A300','#D4AF37','#16A34A','#1F7A3D','#4CAF50','#C62828','#F59E0B','#0D9488','#FFFFFF','#F4F6F8','#E5E7EB','#1A1F2B','#1F2937','#4B5563'];
    expect(Object.values(brand.colors)).toEqual(expected);
    expect(Array.from(css.matchAll(/--xd-color-[a-z-]+:\s*(#[0-9A-F]{6});/g),m=>m[1])).toEqual(expected);
  });
  it('uses the actual Original action variants and avoids a second palette authority in governance',()=>{
    const render=(variant:'default'|'commercial'|'positive'|'danger')=>renderToStaticMarkup(createElement(Button,{variant},'Action'));
    expect(render('default')).toContain('bg-xd-royal');
    expect(render('commercial')).toContain('bg-xd-gold');
    expect(render('positive')).toContain('bg-xd-deep-green');
    expect(render('danger')).toContain('bg-xd-danger');
    expect(brand.roles.canvas).toBe('lightCanvas');
    expect(brand.roles.mutedText).toBe('secondaryText');
    expect(read('app/super-admin/layout.tsx')).not.toContain('super-admin-visual-contract.css');
  });
});

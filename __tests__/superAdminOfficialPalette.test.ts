import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const root=readFileSync('app/super-admin/super-admin-visual-contract.css','utf8');
const shell=readFileSync('app/super-admin/_components/SuperAdminCardNavigationShell.module.css','utf8');
describe('Official XDrive Super Admin palette 2026-12-04',()=>{
 it('defines exactly the eighteen approved design colours',()=>{
  const expected=['#0A234F','#0B2F6B','#0E3FA9','#1D57D8','#F5A300','#D4AF37','#16A34A','#1F7A3D','#4CAF50','#C62828','#F59E0B','#0D9488','#FFFFFF','#F4F6F8','#E5E7EB','#1A1F2B','#1F2937','#4B5563'];
  const actual=Array.from(root.matchAll(/--xd-[a-z-]+:\s*(#[0-9A-F]{6});/g),m=>m[1]);
  expect(actual).toEqual(expected);
 });
 it('uses official canvas and accessible secondary text in root and shell',()=>{
  expect(root).toContain('--sa-v3-bg: var(--xd-light-canvas);');
  expect(root).toContain('--sa-v3-muted: var(--xd-secondary-text);');
  expect(shell).toContain('--sa-v3-bg: var(--xd-light-canvas, #F4F6F8);');
  expect(shell).not.toContain('#F1F5FB');
  expect(shell).not.toContain('#F7FAFE');
 });
});
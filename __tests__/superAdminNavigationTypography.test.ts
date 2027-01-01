import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(p:string)=>readFileSync(p,'utf8');
const shell=read('app/super-admin/_components/SuperAdminHerculesShell.tsx');
const sidebar=read('app/components/workspace/hercules/original/components/console/app-sidebar.tsx');
const topbar=read('app/components/workspace/hercules/original/components/console/top-bar.tsx');
const directory=read('app/super-admin/directory/page.tsx');
const source=read('app/components/workspace/hercules/original/hercules-source-scoped.css');
describe('Original active navigation and directory typography',()=>{
 it('uses original semantic layout, identity and readable typography',()=>{
  expect(shell).toContain('HerculesWorkspaceShell');
  expect(shell).toContain('authorized ? definition.nav : []');
  expect(shell).toContain('<Input');expect(shell).toContain('<Button');
  expect(sidebar).toContain('text-xs font-semibold text-white');
  expect(sidebar).toContain('data-hercules-workspace-identity');
  expect(topbar).toContain('text-sm font-semibold');
  expect(topbar).toContain('Account menu');
  expect(directory).toContain('<PageContainer>');expect(directory).toContain('<PageHeader');expect(directory).toContain('<Panel');
 });
 it('uses original active-navigation and hover selectors and canonical palette source',()=>{
  expect(sidebar).toContain('data-active:bg-sidebar-accent');
  expect(sidebar).toContain('data-active:font-medium');
  expect(sidebar).toContain('hover:text-white');
  expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
  expect(source).toContain('--sidebar');
  expect(shell).not.toContain('SuperAdminCardNavigationShell');
 });
});

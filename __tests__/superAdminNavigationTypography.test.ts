import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const css=readFileSync('app/super-admin/_components/SuperAdminCardNavigationShell.module.css','utf8');
describe('XD-TYPO-003 active navigation shell',()=>{
 it('assigns semantic typography to the active shell and directory',()=>{
  const roles:Record<string,string>={'.sidebarBrandCopy strong':'card-title','.sidebarBrandCopy small':'status-badge','.sidebarLink':'sidebar-navigation','.sidebarLinkActive':'active-navigation','.topbarSearch input':'form-input','.ownerButton':'secondary-button','.ownerMenuIdentity span':'body-secondary','.directoryHeader h1':'page-title','.areaCardHead strong':'card-title','.platformCard span':'body-secondary'};
  for(const [selector,role] of Object.entries(roles)){
   const body=css.split(selector+' {')[1]?.split('}')[0];
   expect(body,selector).toContain('font: var(--sa-type-'+role+');');
  }
  expect(css).not.toMatch(/font-size:\s*(?:[0-9]|1[01])px/);
  expect(css).not.toMatch(/font-weight:\s*(?:[89]\d\d|7[1-9]\d|650)/);
 });
 it('uses official active navigation colours and preserves contrast on hover',()=>{
  expect(css).toContain('.sidebarLinkActive:hover { background: var(--xd-xdrive-gold); color: var(--xd-deep-navy);');
  expect(css).toContain('linear-gradient(180deg, #0B2F6B 0%, #0A234F 100%)');
  expect(css).not.toContain('#FFB625');
  expect(css).not.toContain('#071F4A');
  expect(css).toMatch(/\.sidebarCollapsed \.sidebarLinkActive::after \{\s*display: none;/);
 });
});
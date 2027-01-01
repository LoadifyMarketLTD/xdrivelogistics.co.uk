import {existsSync,readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
describe('workspace activity feed CSP-safe styling',()=>{
 it('retires the old ticker and the inactive legacy shell instead of hiding them with overlays',()=>{
  const base='app/components/workspace/';
  expect(existsSync(base+'WorkspaceShell.tsx')).toBe(false);
  expect(existsSync(base+'WorkspaceShell.module.css')).toBe(false);
  const shell=readFileSync(base+'hercules/workspace-shell.tsx','utf8');
  const topbar=readFileSync(base+'hercules/original/components/console/top-bar.tsx','utf8');
  expect(shell).not.toContain('<style jsx');
  expect(shell+topbar).not.toContain('tickerRoot');
  expect(topbar).toContain('data-hercules-topbar');
 });
});

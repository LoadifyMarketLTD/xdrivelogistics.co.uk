import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync,readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import PageContainer from '../app/components/workspace/hercules/original/components/page-container';
import PageHeader from '../app/components/workspace/hercules/original/components/page-header';
describe('direct original Hercules driver page composition',()=>{
 it('uses one original container/header and keeps all actions and content',()=>{
  const html=renderToStaticMarkup(<PageContainer><PageHeader eyebrow="Driver workspace" title="Profile" description="Manage profile" toolbar={<nav aria-label="Profile sections">Settings</nav>} actions={<><span>Available</span><button type="button">Save profile</button></>}/><section aria-label="Actual profile">Profile controls</section></PageContainer>);
  for(const value of ['max-w-[1600px]','px-4 py-6 md:px-8','Profile','Manage profile','Profile sections','Save profile','Available','Actual profile'])expect(html).toContain(value);
  expect((html.match(/<h1/g)??[]).length).toBe(1);expect(html).not.toContain('<main');expect(html).not.toContain('driver-account-workspace');
 });
 it('retires the old secondary shell and uses one direct Load Alerts page',()=>{
  const route=readFileSync('app/driver/load-alerts/page.tsx','utf8');
  expect(route.match(/<PageContainer\b/g)).toHaveLength(1);expect(route.match(/<PageHeader\b/g)).toHaveLength(1);
  expect(route).toContain('LoadAlertSettings');expect(route).not.toContain('DriverWorkspaceShell');
  expect(existsSync('app/driver/_components/DriverWorkspaceShell.tsx')).toBe(false);
  expect(existsSync('app/driver/driver-account.css')).toBe(false);
 });
 it('preserves actual invoice and marketplace deep-link renderers',()=>{
  expect(readFileSync('app/driver/finance/invoices/[id]/edit/page.tsx','utf8')).toContain('title={invoice.invoice_number}');
  expect(readFileSync('app/driver/loads/[id]/page.tsx','utf8')).toContain('title="Marketplace load"');
 });
});

import {existsSync,readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(file:string)=>readFileSync(file,'utf8');
const root='app/components/workspace/hercules/';
describe('single authentic 4179 workspace shell layout',()=>{
 it('uses original 16rem desktop, 3rem icon and 18rem mobile drawer instead of removed legacy geometry',()=>{
  const sidebar=read(root+'original/components/ui/sidebar.tsx');
  expect(sidebar).toContain('const SIDEBAR_WIDTH = "16rem"');
  expect(sidebar).toContain('const SIDEBAR_WIDTH_ICON = "3rem"');
  expect(sidebar).toContain('const SIDEBAR_WIDTH_MOBILE = "18rem"');
  expect(read(root+'original/components/console/top-bar.tsx')).toContain('h-14');
  for(const file of ['WorkspaceShell.tsx','WorkspaceShell.module.css','workspaceShellContract.ts'])expect(existsSync('app/components/workspace/'+file)).toBe(false);
 });
 it('retains the permission-filtered action centre, alerts and real messenger',()=>{
  const shell=read(root+'workspace-shell.tsx'),sidebar=read(root+'app-sidebar-navigation.ts');
  expect(shell).toContain('p.ready ? p.alertsHref : undefined');
  expect(shell).toContain('p.ready ? p.messagesHref : undefined');
  expect(sidebar).toContain("'/driver/action-centre'");
  expect(sidebar).toContain("'/super-admin/action-centre'");
 });
 it('uses official visual brand assets in the shared 4179 sidebar',()=>{
  const sidebar=read(root+'original/components/console/app-sidebar.tsx');
  expect(sidebar).toContain('src="/brand/xdrive-logo-on-navy.png"');
  expect(sidebar).toContain('src="/brand/xdrive-mark-circle.png"');
  expect(sidebar).toContain('alt="XDrive Logistics"');
 });
 it('does not nest the original shell main landmark in active workspace screens',()=>{
  for(const file of ['app/admin/fleet/resources/page.tsx','app/admin/fleet/returns/page.tsx','app/admin/fleet/vehicles/page.tsx','app/components/workspace/CustomerCompanySettingsPage.tsx','app/components/workspace/MemberDirectoryPage.tsx','app/components/workspace/OperationsDiaryPage.tsx','app/components/workspace/OwnerMemberProfile.tsx','app/components/workspace/WorkspaceEventLogPage.tsx','app/customer/quotes/BookingConfirmationFullPage.tsx','app/driver/_components/OwnerDriverSettingsSectionShell.tsx','app/driver/finance/invoices/[id]/page.tsx','app/driver/history/page.tsx','app/driver/loads/search/page.tsx','app/driver/nearby/page.tsx','app/driver/returns/page.tsx'])expect(read(file),file).not.toMatch(/<main(?:\s|>)/);
 });

});

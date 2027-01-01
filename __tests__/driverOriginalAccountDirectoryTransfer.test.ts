import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read=(file:string)=>readFileSync(file,'utf8');
describe('original Driver and member workspace controls',()=>{
 it('keeps authorized identity and password operations independent of presentation',()=>{
  const profile=read('app/driver/profile/page.tsx'),security=read('app/driver/change-password/page.tsx');
  for(const s of [profile,security]){expect(s).toContain('<PageContainer');expect(s).toContain('<PageHeader');expect(s).not.toContain('driver-account.css');}
  expect(profile).toContain('/api/driver/profile');expect(profile).toContain("method: 'PUT'");
  expect(security).toContain('/api/driver/password');expect(security).toContain('newPassword !== confirmPassword');expect(security).toContain('mustChangePassword');
 });
 it('retains participant-only messaging and independently authenticated notification changes',()=>{
  const messages=read('app/driver/messages/page.tsx'),notifications=read('app/driver/_components/DriverNotificationRegister.tsx');
  expect(messages).toContain('selected.canReply');expect(messages).toContain('selected.conversationId');expect(messages).toContain('<HerculesMessenger');
  for(const m of ['<PageContainer','<PageHeader','<Table','markRead(message.id)','removeNotification(message.id)','markAllRead()','<NotificationPreferencesPanel'])expect(notifications).toContain(m);
 });
 it('retains directory permissions, native dialog focus and event replay/CSV',()=>{
  const directory=read('app/components/workspace/MemberDirectoryPage.tsx'),profile=read('app/components/workspace/OwnerMemberProfile.tsx'),events=read('app/components/workspace/WorkspaceEventLogPage.tsx');
  for(const m of ['privateGroups.canManage','canBookCompany','ownerDirectoryEvidence','no live coordinates exposed','<NativeSelect','<Input'])expect(directory).toContain(m);
  for(const m of ['el.showModal()','previous?.focus()','handleKeys','aria-controls','Restricted records remain private','!member.driverId','<Panel'])expect(profile).toContain(m);
  expect(profile).not.toContain('OwnerMemberProfile.module.css');
  expect(profile).toContain('content=useRef<HTMLDivElement>(null)');
  expect(profile).toContain('createPortal(<div className="hercules-original-surface"');
  for(const m of ['downloadCsv','UUID_RE.test(event.job_id)','window.print()','<NativeSelect','<Input'])expect(events).toContain(m);
 });
});

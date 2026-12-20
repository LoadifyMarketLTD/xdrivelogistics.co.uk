import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
const read=(path:string)=>fs.readFileSync(path,'utf8');
describe('Original Hercules Messenger route integration',()=>{
  it('routes administrative, broker and customer screens through the original page',()=>{
    for(const route of ['admin','broker','customer'])expect(read('app/'+route+'/messages/page.tsx')).toContain('ParticipantMessagesPage');
    const screen=read('app/components/workspace/ParticipantMessagesPage.tsx');
    expect(screen).toContain('<HerculesMessenger');
    expect(screen).not.toContain('ApprovedMessagesBoard');
    expect(screen).toContain("fetch('/api/workspace/messages'");
  });
  it('routes both driver workspaces through the original page without changing the driver API',()=>{
    const screen=read('app/driver/messages/page.tsx');
    expect(screen).toContain('<HerculesMessenger');
    expect(screen).not.toContain('ApprovedMessagesBoard');
    expect(screen).toContain("fetch('/api/driver/messages'");
    expect(screen).toContain('ProtectedRoute allowedRoles');
    expect(screen).toContain('routeTabs={!isOwnerDriver');
  });
  it('uses the original source components and scoped theme',()=>{
    const wrapper=read('app/components/workspace/hercules/messenger.tsx');
    expect(wrapper).toContain('./original/routes/_app/messenger');
    expect(wrapper).toContain('hercules-source-scoped.css');
    const source=read('app/components/workspace/hercules/original/routes/_app/messenger.tsx');
    expect(source).toContain('../../components/ui/textarea');
    expect(source).toContain('../../adapters/messenger-ops');
    expect(source).not.toContain('ApprovedMessagesBoard');
    expect(source).not.toContain('demo session');
  });
});

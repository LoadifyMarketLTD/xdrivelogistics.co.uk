import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import Messenger from '../app/components/workspace/hercules/messenger';
import type { ApprovedMessageThread } from '../app/components/workspace/ApprovedMessagesBoard';

const thread: ApprovedMessageThread = {key:'a',conversationId:'c',counterpartUserId:'u',counterpartName:'Verified participant',counterpartCompanyId:null,counterpartCompanyName:null,context:null,canReply:true,latestAt:null,latestBody:'Test only',messages:[{id:'m',body:'Test only',direction:'inbound',createdAt:null,senderUserId:'u',recipientUserId:'actor'}]};
const props={threads:[thread],selected:thread,loading:false,error:'',reply:'',sending:false,selectedJobHref:null,onSelect:()=>{},onReply:()=>{},onSend:()=>{},onRefresh:()=>{},onJob:()=>{},legacyLabel:'Legacy message record',immutableLabel:'messages are immutable once sent',scopeLabel:'Participant scoped',sendLabel:'Send Reply',readStateLabel:'no fabricated read-state',missingContext:false,openJobLabel:'Open job',missingContextLabel:'arbitrary recipient creation stays disabled'};
const render=(patch:Partial<typeof props>={})=>renderToStaticMarkup(createElement(Messenger,{...props,...patch}));
describe('Hercules administrative messenger',()=>{
  it('renders original two-column rail and verified thread',()=>{const html=render();expect(html).toContain('data-hercules-messenger');expect(html).toContain('lg:grid-cols-[360px_minmax(0,1fr)]');expect(html).toContain('Verified participant');expect(html).toContain('Test only');expect(html).toContain('Send Reply');expect(html).not.toContain('data-approved-messages');});
  it('hides reply for historical or unauthorized threads',()=>{const html=render({selected:{...thread,conversationId:null,canReply:false}});expect(html).toContain('Reply unavailable');expect(html).not.toContain('aria-label="Send message"');});
  it('does not expose stale messages during request failure',()=>{const html=render({error:'Network failure'});expect(html).toContain('Messages unavailable');expect(html).not.toContain('Test only');});
  it('keeps read-state truthful',()=>{expect(render()).toContain('Read state: not tracked');});
});

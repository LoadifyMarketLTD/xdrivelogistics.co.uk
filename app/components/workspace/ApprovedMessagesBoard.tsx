'use client';
// Hercules messenger.tsx: searchable conversation rail + selected thread.
// Preserve all participant-scoped XDrive controls and contextual record links.
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {MessagesSquare,Truck,Search,RefreshCw,Info,Send,Paperclip,ChevronRight} from 'lucide-react';
import PageContainer from './hercules/page-container';
import PageHeader from './hercules/page-header';
import styles from './ApprovedMessagesBoard.module.css';

type MessageRow={id:string;body:string;createdAt:string|null;direction:'inbound'|'outbound';senderUserId:string|null;recipientUserId:string|null};
type ThreadContext={kind:'quote'|'job';conversationId:string;bidId:string|null;jobId:string;loadRef:string;routeLabel:string;status:string|null;jobStatus:string|null};
export type ApprovedMessageThread={key:string;conversationId:string|null;counterpartUserId:string|null;counterpartName:string;counterpartCompanyId:string|null;counterpartCompanyName:string|null;counterpartCategory?:'customer'|'driver'|'company'|null;context:ThreadContext|null;canReply:boolean;latestAt:string|null;latestBody:string;messages:MessageRow[]};
export const messageCategories=['All','Customers','Drivers','Companies','Quotes','Jobs','Other'] as const;
export type MessageCategory=typeof messageCategories[number];
export function matchesMessageCategory(t:ApprovedMessageThread,c:MessageCategory){return c==='All'||(c==='Customers'&&t.counterpartCategory==='customer')||(c==='Drivers'&&t.counterpartCategory==='driver')||(c==='Quotes'&&t.context?.kind==='quote')||(c==='Jobs'&&t.context?.kind==='job')||(c==='Companies'&&!!t.counterpartCompanyId)||(c==='Other'&&!t.context&&!t.counterpartCompanyId&&!t.counterpartCategory);}
export function filterMessageThreads(threads:ApprovedMessageThread[],category:MessageCategory,query:string){const q=query.trim().toLowerCase();return threads.filter(t=>matchesMessageCategory(t,category)&&[t.counterpartName,t.counterpartCompanyName,t.context?.loadRef,t.context?.routeLabel,t.latestBody,...t.messages.map(m=>m.body)].some(v=>(v??'').toLowerCase().includes(q)));}
function time(s:string|null){if(!s)return 'Time unavailable';const date=new Date(s);return Number.isNaN(date.getTime())?'Time unavailable':date.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});}
const kind=(t:ApprovedMessageThread)=>t.context?.kind==='quote'?'Quote':t.context?.kind==='job'?'Booking':t.conversationId?'Conversation':'Legacy';
type Props={threads:ApprovedMessageThread[];selected:ApprovedMessageThread|null;loading:boolean;error:string;reply:string;sending:boolean;selectedJobHref:string|null;onSelect:(key:string)=>void;onReply:(value:string)=>void;onSend:()=>void;onRefresh:()=>void;onJob:()=>void;legacyLabel:string;immutableLabel:string;scopeLabel:string;sendLabel:string;readStateLabel:string;missingContext:boolean;openJobLabel:string;missingContextLabel:string;heading?:string;description?:string;eyebrow?:string;routeTabs?:ReactNode};
export default function ApprovedMessagesBoard({threads,selected,loading,error,reply,sending,selectedJobHref,onSelect,onReply,onSend,onRefresh,onJob,legacyLabel,immutableLabel,scopeLabel,sendLabel,readStateLabel,missingContext,openJobLabel,missingContextLabel,heading="Messages",description="Transport conversations and verified commercial context",eyebrow,routeTabs}:Props){
 const [category,setCategory]=useState<MessageCategory>('All'),[query,setQuery]=useState('');
 const visible=useMemo(()=>filterMessageThreads(threads,category,query),[threads,category,query]);
 const chat=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(chat.current)chat.current.scrollTop=chat.current.scrollHeight},[selected?.key,selected?.messages.length]);
 const available=!loading&&!error;
 return <PageContainer className={styles.root}>
 <div data-approved-messages="3118" data-hercules-messenger aria-label="Messages" className={styles.page}>
 <PageHeader eyebrow={eyebrow||'Communication'} title={heading} description={description} toolbar={routeTabs} actions={<button className={styles.action} type="button" onClick={onRefresh} disabled={loading||sending}><RefreshCw size={16}/>{loading?'Refreshing...':'Refresh'}</button>}/>
 <div className={styles.layout}>
 <aside className={styles.conversations} aria-label="Message conversations">
 <div className={styles.toolbar}>
 <div className={styles.categories} role="group" aria-label="Conversation categories">{messageCategories.map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}{available?' '+threads.filter(t=>matchesMessageCategory(t,c)).length:''}</button>)}</div>
 <label className={styles.search}><Search size={17}/><input type="search" aria-label="Search conversations" placeholder="Search conversations..." value={query} onChange={e=>setQuery(e.target.value)}/></label>
 </div>
 <ul className={styles.list}>{loading?<li role="status">Loading conversations...</li>:error?<li role="status">Conversations could not be verified. Refresh to retry.</li>:visible.length?visible.map(t=><li key={t.key}><button className={styles.contact} aria-pressed={selected?.key===t.key} type="button" disabled={sending} onClick={()=>onSelect(t.key)}><span className={styles.threadTitle}><strong>{t.counterpartName}</strong><small>{time(t.latestAt)}</small></span><span className={styles.preview}><span className={styles.kind}>{kind(t)}</span><span>{t.latestBody||'No messages'}</span></span><small>{t.context?.loadRef||t.counterpartCompanyName||scopeLabel}</small></button></li>):<li>{threads.length?'No conversations match these filters.':'No verified conversations yet.'}</li>}</ul>
 <footer>{available?visible.length+' of '+threads.length+' conversations':'Records unavailable'} | Read state: Not tracked</footer></aside>
 <div className={styles.chat} aria-label="Conversation">
 {loading?<div className={styles.empty} role="status">Loading messages...</div>:error?<div className={styles.empty}>Messages unavailable. Use Refresh to retry.</div>:!selected?<div className={styles.empty}><MessagesSquare size={34}/><h2>{missingContext?'No verified conversation for this context':threads.length?'Choose a conversation':'No messages yet'}</h2><p>Start new messages from an authorised quote or transport relationship. {missingContextLabel}.</p></div>:<>
 <header className={styles.chatHeader}><div><h2>{selected.counterpartName}</h2><p>{selected.counterpartCompanyName??scopeLabel} | {kind(selected)}{selected.context?' | '+selected.context.loadRef:''}</p></div>{selectedJobHref&&<button className={styles.action} type="button" onClick={onJob}>{openJobLabel}<ChevronRight size={16}/></button>}</header>
 <details className={styles.details} key={selected.key}><summary><Info size={16}/> Conversation Details</summary><div className={styles.detailGrid}><div><strong>{selected.counterpartName}</strong><p>{selected.counterpartCompanyName??'Company not recorded'}</p><small>{selected.conversationId?'Conversation '+selected.conversationId.slice(0,8).toUpperCase():legacyLabel}</small></div><div><h3><Truck size={16}/> Related Booking / Quote</h3>{selected.context?<><strong>{selected.context.loadRef}</strong><p>{selected.context.routeLabel}</p><small>{selected.context.jobStatus??selected.context.status??'Context linked'}</small></>:<p>No verified booking or quote linked.</p>}</div><div><h3><Paperclip size={16}/> Shared Files</h3><p>File sharing is not available through the current messaging service. Use the authorised job document register.</p></div><div><h3>Communication status</h3><p>{readStateLabel}. No live presence, delivery receipt or read receipt is inferred.</p></div></div></details>
 <div className={styles.messages} ref={chat} role="log" aria-label="Message history">{selected.messages.map(m=><article key={m.id} data-direction={m.direction}><div className={styles.bubble}><strong>{m.direction==='outbound'?'You':selected.counterpartName}</strong><p>{m.body}</p><small>{time(m.createdAt)} | {m.direction==='outbound'?'Sent':'Received'}</small></div></article>)}{!selected.messages.length&&<p>No recorded messages.</p>}</div>
 {selected.canReply&&selected.conversationId?<form className={styles.composer} onSubmit={e=>{e.preventDefault();if(!sending&&reply.trim())onSend()}}><label><span>Reply</span><textarea aria-label="Type a message" placeholder="Type a message..." value={reply} maxLength={4000} disabled={sending} onChange={e=>onReply(e.target.value)} rows={3}/></label><div><small>{reply.length}/4000 | {immutableLabel}</small><button type="submit" disabled={sending||!reply.trim()}><Send size={16}/>{sending?'Sending...':sendLabel}</button></div></form>:<div className={styles.readonly}>Reply unavailable for this historical record. The message remains visible and unchanged.</div>}</>}
 </div>
 </div>
 </div></PageContainer>;
}

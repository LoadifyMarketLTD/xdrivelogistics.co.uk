'use client';
import { useState, useEffect, useRef } from "react";
import { MessagesSquare, Send, RefreshCw } from "lucide-react";
import PageContainer from "../../components/page-container";
import PageHeader from "../../components/page-header";
import StatusBadge from "../../components/status-badge";
import TableToolbar from "../../components/table-toolbar";
import { Button } from "../../components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../../components/ui/empty";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils";
import { adapt, formatDateTime, formatTime, KIND_LABEL, type Conversation, type MessengerProps } from "../../adapters/messenger-ops";
import { filterMessageThreads, matchesMessageCategory, messageCategories, type MessageCategory } from "../../../../messenger-model";
export default function MessengerPage(p: MessengerProps) {
  const [filter, setFilter] = useState<MessageCategory>("All");
  const [q, setQ] = useState("");
  const selected = !p.loading && !p.error && p.selected ? adapt(p.selected) : undefined;
  const rows = p.loading || p.error ? [] : filterMessageThreads(p.threads,filter,q).map(adapt);
  const open = (c: Conversation) => p.onSelect(c.id);
  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Communication"
        title="Messenger" toolbar={p.routeTabs}
        description="Load, quote and booking conversations keep their operational context."
        actions={<Button variant="secondary" disabled={p.loading || p.sending} onClick={p.onRefresh}><RefreshCw className="size-4" /> Refresh</Button>}
      />
      <div data-hercules-messenger className="grid min-h-[620px] grid-cols-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0">
          <TableToolbar
            stacked
            search={q}
            onSearch={setQ}
            placeholder="Search conversations…"
            value={filter}
            onChange={setFilter}
            filters={messageCategories.map(c => ({value:c,label:c,count:p.loading || p.error ? undefined : p.threads.filter(t=>matchesMessageCategory(t,c)).length}))}
          />
          <ul className="max-h-[300px] flex-1 divide-y overflow-y-auto lg:max-h-[560px]">
            {p.loading ? <li role="status" className="p-8 text-center text-sm">Loading conversations...</li> : p.error ? <li role="status" className="p-8 text-center text-sm">Messages unavailable. Refresh to retry.</li> : null}
            {rows.map((c) => {
              const last = c.messages.at(-1);

              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => open(c)} disabled={p.sending} aria-pressed={selected?.id === c.id}
                    className={cn("w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-muted/50", selected?.id === c.id && "bg-accent/60 shadow-[inset_3px_0_0_var(--primary)]")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{c.subject}</span>
                      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{last ? formatTime(last.at) : c.source.latestAt ? formatTime(c.source.latestAt) : ""}</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <StatusBadge tone={c.kind === "booking" ? "primary" : c.kind === "quote" ? "accent" : "neutral"} dot={false} className="h-5 text-sm">
                        {KIND_LABEL[c.kind]}
                      </StatusBadge>
                      <span className="truncate text-sm text-muted-foreground">{last ? `${last.from}: ${last.body}` : c.source.latestBody || "No messages"}</span>

                    </div>
                  </button>
                </li>
              );
            })}
            {rows.length === 0 && !p.loading && !p.error ? <li className="p-8 text-center text-sm text-muted-foreground">No conversations match.</li> : null}
          </ul><p className="border-t p-3 text-sm text-muted-foreground">Read state: not tracked</p>
        </div>
        <Thread conversation={selected} p={p} key={selected?.id ?? "none"} />
      </div>
    </PageContainer>
  );
}

function Thread({ conversation, p }: { conversation: Conversation | undefined; p: MessengerProps }) {
  const body = p.reply;
  const setBody = p.onReply;
  const subject = conversation?.subject;
  const history=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(history.current)history.current.scrollTop=history.current.scrollHeight;},[conversation?.id,conversation?.messages.length]);
  if (!subject) {
    return (
      <Empty className="py-20">
        <EmptyHeader>
          <EmptyMedia variant="icon"><MessagesSquare /></EmptyMedia>
          <EmptyTitle>{p.loading ? "Loading messages..." : p.error ? "Messages unavailable" : p.missingContext ? "No verified conversation for this context" : "Select a conversation"}</EmptyTitle>
          <EmptyDescription>Or open a verified conversation from a quote or booking. {p.missingContextLabel}.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const send = () => {
    if (conversation?.source.canReply && conversation.source.conversationId && !p.sending && body.trim()) p.onSend();
  };
  return (
    <div className="flex min-h-[420px] min-w-0 flex-col">
      <div className="border-b px-5 py-3">
        <p className="truncate font-semibold">{subject}</p>{p.selectedJobHref && <Button variant="secondary" onClick={p.onJob}>{p.openJobLabel}</Button>}
        <p className="truncate text-sm text-muted-foreground">{(conversation?.participants ?? []).join(" | ")}</p>
      </div>
      <details className="border-b px-5 py-3 text-sm"><summary className="font-medium">Conversation details</summary><p>{conversation?.source.context?.loadRef ?? "No verified booking or quote linked."} {conversation?.source.context?.routeLabel}</p><p>{conversation?.source.context?.jobStatus ?? conversation?.source.context?.status}</p><p>{conversation?.source.conversationId ? p.scopeLabel : p.legacyLabel}. {p.readStateLabel}.</p><p>File sharing unavailable. Use the authorised job document register.</p></details>
      <div className="flex-1 space-y-3 overflow-y-auto bg-muted/20 p-5" ref={history} role="log" aria-label="Message history">
        {(conversation?.messages ?? []).map((m) => {
          const mine = m.direction === "outbound";
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm", mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}>
                {!mine ? <p className="pb-0.5 text-sm font-semibold text-muted-foreground">{m.from}</p> : null}
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className={cn("pt-1 text-sm", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{formatDateTime(m.at)}</p>
              </div>
            </div>
          );
        })}
        {!conversation?.messages.length ? <p className="text-center text-sm text-muted-foreground">No recorded messages.</p> : null}
      </div>
      {conversation?.source.canReply && conversation.source.conversationId ? <form
        className="flex gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Write a message…"
          className="min-h-10 flex-1 resize-none"
          maxLength={4000} disabled={p.sending} aria-label="Write a message"
        />
        <Button type="submit" disabled={p.sending || !body.trim()} aria-label="Send message">
          <Send className="size-4" />{p.sending ? "Sending..." : p.sendLabel}
        </Button>
      </form> : <p className="border-t p-3 text-sm">Reply unavailable for this historical record.</p>}{conversation?.source.canReply && conversation.source.conversationId && <p className="px-3 pb-3 text-sm text-muted-foreground">{body.length}/4000 | {p.immutableLabel}</p>}
    </div>
  );
}

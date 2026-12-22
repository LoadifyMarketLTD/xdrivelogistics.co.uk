import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquare, Send } from "lucide-react";
import { z } from "zod";
import PageContainer from "@/components/page-container.tsx";
import PageHeader from "@/components/page-header.tsx";
import StatusBadge from "@/components/status-badge.tsx";
import TableToolbar from "@/components/table-toolbar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import { matches } from "@/lib/collections.ts";
import { conversationContext, findConversation } from "@/lib/conversation-context.ts";
import { formatDateTime, formatTime } from "@/lib/format.ts";
import { conversationIdFor } from "@/domain/ops-store.ts";
import { cn } from "@/lib/utils.ts";
import type { Conversation, ConversationKind } from "@/domain/types.ts";

const KINDS = ["load", "quote", "booking", "direct"] as const;

export const Route = createFileRoute("/_app/messenger")({
  validateSearch: z.object({
    c: z.string().optional().catch(undefined),
    kind: z.enum(KINDS).optional().catch(undefined),
    ref: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Messenger | XDrive Operations" }] }),
  component: MessengerPage,
});

type Filter = "all" | "unread" | ConversationKind;
const KIND_LABEL: Record<ConversationKind, string> = { load: "Load", quote: "Quote", booking: "Booking", direct: "Direct" };

function MessengerPage() {
  const { data, me, run } = useOps();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  // Opening from a record: reuse its thread or prepare a new one in context.
  const fromRecord = search.kind && search.ref ? findConversation(data, search.kind, search.ref) : undefined;
  const pending = search.kind && search.ref && !fromRecord ? conversationContext(search.kind, search.ref, data, me) : null;
  const selectedId = search.c ?? fromRecord?.id ?? (pending ? conversationIdFor(pending.kind, pending.refId) : data.conversations[0]?.id);
  const selected = data.conversations.find((c) => c.id === selectedId) ?? (fromRecord && fromRecord.participants.includes(me) ? fromRecord : undefined);

  const rows = data.conversations.filter(
    (c) => (filter === "all" || (filter === "unread" ? c.unreadBy.includes(me) : c.kind === filter)) && matches(q, c.subject, ...c.participants),
  );

  const open = (c: Conversation) => {
    if (c.unreadBy.includes(me)) run({ type: "markRead", conversationId: c.id });
    void navigate({ search: { c: c.id }, replace: true });
  };

  return (
    <PageContainer className="max-w-none">
      <PageHeader
        eyebrow="Communication"
        title="Messenger"
        description="Load, quote and booking conversations keep their operational context. Messages stay in this demo session."
      />
      <div className="grid min-h-[620px] grid-cols-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0">
          <TableToolbar
            stacked
            search={q}
            onSearch={setQ}
            placeholder="Search conversations…"
            value={filter}
            onChange={setFilter}
            filters={[
              { value: "all", label: "All", count: data.conversations.length },
              { value: "unread", label: "Unread", count: data.conversations.filter((c) => c.unreadBy.includes(me)).length },
              ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] })),
            ]}
          />
          <ul className="max-h-[300px] flex-1 divide-y overflow-y-auto lg:max-h-[560px]">
            {pending ? (
              <li className="bg-xd-gold/10 px-4 py-3 text-sm">
                <p className="font-medium">{pending.subject}</p>
                <p className="text-xs text-muted-foreground">New conversation · {pending.participants.filter((p) => p !== me).join(", ")}</p>
              </li>
            ) : null}
            {rows.map((c) => {
              const last = c.messages.at(-1);
              const unread = c.unreadBy.includes(me);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => open(c)}
                    className={cn("w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-muted/50", selected?.id === c.id && "bg-accent/60 shadow-[inset_3px_0_0_var(--primary)]")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", unread ? "font-semibold" : "font-medium")}>{c.subject}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{last ? formatTime(last.at) : ""}</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <StatusBadge tone={c.kind === "booking" ? "primary" : c.kind === "quote" ? "accent" : "neutral"} dot={false} className="h-5 text-[10px]">
                        {KIND_LABEL[c.kind]}
                      </StatusBadge>
                      <span className="truncate text-xs text-muted-foreground">{last ? `${last.from}: ${last.body}` : "No messages"}</span>
                      {unread ? <span className="ml-auto size-2 shrink-0 rounded-full bg-xd-gold" aria-label="Unread" /> : null}
                    </div>
                  </button>
                </li>
              );
            })}
            {rows.length === 0 && !pending ? <li className="p-8 text-center text-sm text-muted-foreground">No conversations match.</li> : null}
          </ul>
        </div>
        <Thread conversation={selected} pending={pending} key={selected?.id ?? pending?.refId ?? "none"} />
      </div>
    </PageContainer>
  );
}

function Thread({ conversation, pending }: { conversation: Conversation | undefined; pending: ReturnType<typeof conversationContext> }) {
  const { me, run } = useOps();
  const navigate = Route.useNavigate();
  const [body, setBody] = useState("");
  const subject = conversation?.subject ?? pending?.subject;
  if (!subject) {
    return (
      <Empty className="py-20">
        <EmptyHeader>
          <EmptyMedia variant="icon"><MessagesSquare /></EmptyMedia>
          <EmptyTitle>Select a conversation</EmptyTitle>
          <EmptyDescription>Or open one from a load, quote or booking.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const id = conversation?.id ?? (pending ? conversationIdFor(pending.kind, pending.refId) : "");
  const send = () => {
    const ok = run({
      type: "sendMessage",
      conversationId: id,
      body,
      open: pending ? { kind: pending.kind, refId: pending.refId, subject: pending.subject, participants: pending.participants } : undefined,
    });
    if (ok) {
      setBody("");
      if (pending) void navigate({ search: { c: id }, replace: true });
    }
  };
  return (
    <div className="flex min-h-[420px] min-w-0 flex-col">
      <div className="border-b px-5 py-3">
        <p className="truncate font-semibold">{subject}</p>
        <p className="truncate text-xs text-muted-foreground">{(conversation?.participants ?? pending?.participants ?? []).join(" · ")}</p>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto bg-muted/20 p-5">
        {(conversation?.messages ?? []).map((m) => {
          const mine = m.from === me;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm", mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}>
                {!mine ? <p className="pb-0.5 text-[11px] font-semibold text-muted-foreground">{m.from}</p> : null}
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className={cn("pt-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{formatDateTime(m.at)}</p>
              </div>
            </div>
          );
        })}
        {!conversation ? <p className="text-center text-xs text-muted-foreground">Start the conversation. It will stay linked to this record.</p> : null}
      </div>
      <form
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
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Write a message…"
          className="min-h-10 flex-1 resize-none"
          maxLength={2000}
        />
        <Button type="submit" disabled={!body.trim()} aria-label="Send message">
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}

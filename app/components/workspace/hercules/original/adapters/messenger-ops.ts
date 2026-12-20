import type { ReactNode } from "react";
import type { ApprovedMessageThread } from "../../../messenger-model";
export type MessengerProps = {
  threads: ApprovedMessageThread[]; selected: ApprovedMessageThread | null;
  loading: boolean; error: string; reply: string; sending: boolean;
  selectedJobHref: string | null; onSelect: (key: string) => void;
  onReply: (value: string) => void; onSend: () => void; onRefresh: () => void;
  onJob: () => void; legacyLabel: string; immutableLabel: string; scopeLabel: string;
  sendLabel: string; readStateLabel: string; missingContext: boolean; openJobLabel: string;
  missingContextLabel: string; heading?: string; description?: string; eyebrow?: string; routeTabs?: ReactNode;
};
type ConversationKind = "quote" | "booking" | "direct" | "legacy";
export type Conversation = {
  id: string; subject: string; participants: string[]; kind: ConversationKind;
  messages: { id: string; from: string; direction: "inbound" | "outbound"; body: string; at: string | null }[];
  source: ApprovedMessageThread;
};
export function adapt(t: ApprovedMessageThread): Conversation {
  return {id:t.key,subject:t.counterpartName, participants:[t.counterpartCompanyName ?? "Participant scoped"],
    kind:t.context?.kind==="quote"?"quote":t.context?.kind==="job"?"booking":t.conversationId?"direct":"legacy",
    messages:t.messages.map(m=>({id:m.id,from:m.direction==="outbound"?"You":t.counterpartName,direction:m.direction,body:m.body,at:m.createdAt})),source:t};
}
export function formatDateTime(value: string | null, short=false) {
  if(!value) return "Time unavailable";
  const date=new Date(value);
  return Number.isNaN(date.getTime())?"Time unavailable":date.toLocaleString("en-GB",short?{hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"}:{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"});
}
export const formatTime=(value:string|null)=>formatDateTime(value,true);
export const KIND_LABEL: Record<ConversationKind,string>={quote:"Quote",booking:"Booking",direct:"Conversation",legacy:"Legacy"};

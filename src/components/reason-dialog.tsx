import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";

export type ReasonRequest = {
  title: string;
  description: string;
  confirm: string;
  /** Suggested reasons; "Other" always allows free text. Not a policy list. */
  options: string[];
  onConfirm: (reason: string) => boolean;
};

/** Collects a mandatory reason before an exception outcome is recorded. */
export default function ReasonDialog({ request, onClose }: { request: ReasonRequest | null; onClose: () => void }) {
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">{request ? <ReasonForm key={request.title} request={request} onClose={onClose} /> : null}</DialogContent>
    </Dialog>
  );
}

function ReasonForm({ request, onClose }: { request: ReasonRequest; onClose: () => void }) {
  const options = [...request.options, "Other"];
  const [choice, setChoice] = useState(options[0]);
  const [detail, setDetail] = useState("");
  const reason = choice === "Other" ? detail.trim() : detail.trim() ? `${choice}: ${detail.trim()}` : choice;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{request.title}</DialogTitle>
        <DialogDescription>{request.description}</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="reason-choice">Reason</FieldLabel>
        <NativeSelect id="reason-choice" className="w-full" value={choice} onChange={(e) => setChoice(e.target.value)}>
          {options.map((o) => <NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>)}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="reason-detail">{choice === "Other" ? "Describe what happened" : "Detail (optional)"}</FieldLabel>
        <Textarea id="reason-detail" rows={2} maxLength={300} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </Field>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Back</Button>
        <Button variant="destructive" disabled={reason.length < 3} onClick={() => { if (request.onConfirm(reason)) onClose(); }}>{request.confirm}</Button>
      </DialogFooter>
    </>
  );
}

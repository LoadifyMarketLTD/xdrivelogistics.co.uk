import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import type { ComplianceDocument } from "@/domain/types.ts";

const REASONS = ["Document illegible", "Expired on upload", "Name does not match the account", "Wrong document type", "Insurance does not name the vehicle operator", "Other"];

/** Approve or reject a document in review, with a mandatory reason on rejection. */
export default function ReviewDocumentButtons({ doc }: { doc: ComplianceDocument }) {
  const { run } = useOps();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  const full = reason === "Other" ? detail.trim() : detail.trim() ? `${reason}: ${detail.trim()}` : reason;

  return (
    <span className="flex justify-end gap-1.5">
      <Button size="sm" onClick={() => run({ type: "reviewDocument", id: doc.id, approve: true }, `${doc.type} approved for ${doc.entityName}`)}>Approve</Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Reject</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject {doc.type}</DialogTitle>
            <DialogDescription>{doc.entityName} · {doc.ownerParty}. The holder sees this reason and can resubmit.</DialogDescription>
          </DialogHeader>
          <NativeSelect className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Rejection reason">
            {REASONS.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
          </NativeSelect>
          <Textarea rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Add detail for the holder (optional)" maxLength={200} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!full}
              onClick={() => {
                if (run({ type: "reviewDocument", id: doc.id, approve: false, reason: full }, "Document rejected with reason")) setOpen(false);
              }}
            >
              Reject document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}

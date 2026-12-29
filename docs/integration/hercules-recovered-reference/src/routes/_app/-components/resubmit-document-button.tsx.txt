import { useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useOps } from "@/hooks/use-ops.ts";
import type { ComplianceDocument } from "@/domain/types.ts";

/**
 * Resubmits a document for review. The holder enters the expiry printed on
 * the new document; no default validity period is assumed. The file itself
 * is not uploaded in this prototype (no storage is connected).
 */
export default function ResubmitDocumentButton({ doc }: { doc: ComplianceDocument }) {
  const { run } = useOps();
  const [open, setOpen] = useState(false);
  const [expires, setExpires] = useState("");
  const submit = () => {
    if (!expires) return;
    const iso = new Date(`${expires}T23:59:59Z`).toISOString();
    if (run({ type: "resubmitDocument", id: doc.id, expiresAt: iso }, `${doc.type} sent for review. No file was uploaded.`)) setOpen(false);
  };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <Upload className="size-3.5" /> {doc.status === "rejected" ? "Resubmit" : "Upload renewal"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{doc.status === "rejected" ? "Resubmit" : "Renew"} {doc.type}</DialogTitle>
            <DialogDescription>{doc.entityName}. Document storage is not connected in this prototype, so no file is attached.</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={`exp-${doc.id}`}>Expiry date on the new document</FieldLabel>
            <Input id={`exp-${doc.id}`} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            <FieldDescription>XDrive compliance checks this date during review.</FieldDescription>
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={!expires}>Send for review</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

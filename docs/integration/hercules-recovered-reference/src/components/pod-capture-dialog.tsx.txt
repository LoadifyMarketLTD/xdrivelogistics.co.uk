import { useState } from "react";
import { Camera, LocateFixed, X } from "lucide-react";
import SignaturePad from "@/components/signature-pad.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useGeolocation } from "@/hooks/use-geolocation.ts";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { sessionEvidenceStore } from "@/lib/evidence-store.ts";
import type { EvidenceItem, PodException, ProofOfDelivery } from "@/domain/types.ts";

const EXCEPTIONS: Record<PodException, string> = {
  none: "Delivered in full",
  partial: "Partial delivery (short)",
  damaged: "Delivered with damage",
};

const GEO_TEXT = {
  not_requested: "Not requested",
  denied: "Permission denied. Re-enable location for this site in browser settings.",
  unavailable: "Location unavailable on this device.",
  demo_generated: "Generated",
} as const;

/**
 * Stop-specific proof of delivery capture: real signature, real photos and
 * a real device position where the browser allows it. Evidence stays in this
 * browser session (not persisted); the record says so.
 */
export default function PodCaptureDialog({ pod, onClose }: { pod: ProofOfDelivery | null; onClose: () => void }) {
  return (
    <Dialog open={!!pod} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">{pod ? <CaptureForm key={pod.id} pod={pod} onClose={onClose} /> : null}</DialogContent>
    </Dialog>
  );
}

function CaptureForm({ pod, onClose }: { pod: ProofOfDelivery; onClose: () => void }) {
  const { run } = useOps();
  const geo = useGeolocation();
  const [recipient, setRecipient] = useState("");
  const [exception, setException] = useState<PodException>("none");
  const [note, setNote] = useState("");
  const [signature, setSignature] = useState<Blob | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const maxPhotos = ASSUMPTIONS.podMaxPhotos.value;
  const maxBytes = ASSUMPTIONS.podPhotoMaxBytes.value;

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const list = [...files];
    const bad = list.find((f) => !f.type.startsWith("image/") || f.size > maxBytes);
    if (bad) {
      setPhotoError(`${bad.name}: use an image under ${Math.round(maxBytes / 1024 / 1024)} MB.`);
      return;
    }
    setPhotoError(null);
    setPhotos((p) => [...p, ...list].slice(0, maxPhotos));
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const at = new Date().toISOString();
    const sig: EvidenceItem | null = signature ? await sessionEvidenceStore.put("signature", signature, at) : null;
    const pics = await Promise.all(photos.map((f) => sessionEvidenceStore.put("photo", f, at)));
    const ok = run(
      { type: "capturePod", podId: pod.id, recipientName: recipient, exception, note, signature: sig, photos: pics, geo: geo.location },
      `Proof of delivery captured for ${pod.location.city}`,
    );
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Capture proof of delivery</DialogTitle>
        <DialogDescription>
          {pod.location.city}, {pod.location.region}. Evidence is kept in this browser session only and is not uploaded or stored.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="pod-exception">Outcome</FieldLabel>
          <NativeSelect id="pod-exception" className="w-full" value={exception} onChange={(e) => setException(e.target.value as PodException)}>
            {(Object.keys(EXCEPTIONS) as PodException[]).map((k) => (
              <NativeSelectOption key={k} value={k}>{EXCEPTIONS[k]}</NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>Refused or failed drops are recorded on the stop, not here.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="pod-recipient">Recipient name</FieldLabel>
          <Input id="pod-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Sarah Collins" autoComplete="off" />
        </Field>
        <Field>
          <FieldLabel>Signature</FieldLabel>
          <SignaturePad label="Recipient signature" onChange={setSignature} />
        </Field>
        <Field>
          <FieldLabel htmlFor="pod-photos">Photos ({photos.length}/{maxPhotos})</FieldLabel>
          <label htmlFor="pod-photos" className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 text-sm text-muted-foreground hover:bg-muted/40">
            <Camera className="size-4" /> Take or choose photos
          </label>
          <input id="pod-photos" type="file" accept="image/*" capture="environment" multiple className="sr-only" disabled={photos.length >= maxPhotos} onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
          {photoError ? <p className="text-xs text-destructive" role="alert">{photoError}</p> : null}
          {photos.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {photos.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
                  <span className="max-w-32 truncate">{f.name}</span>
                  <button type="button" aria-label={`Remove ${f.name}`} className="flex size-6 cursor-pointer items-center justify-center rounded hover:bg-background" onClick={() => setPhotos((p) => p.filter((_, k) => k !== i))}>
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Field>
        <Field>
          <FieldLabel>Device location</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={geo.request} disabled={geo.busy}>
              <LocateFixed className="size-3.5" /> {geo.busy ? "Locating…" : geo.location.status === "captured" ? "Refresh position" : "Record position"}
            </Button>
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {geo.location.status === "captured"
                ? `${geo.location.fix.lat.toFixed(5)}, ${geo.location.fix.lng.toFixed(5)} · ±${geo.location.fix.accuracyM} m`
                : GEO_TEXT[geo.location.status]}
            </span>
          </div>
          <FieldDescription>Optional. A position is recorded, not verified against the stop address.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="pod-note">{exception === "none" ? "Delivery notes" : "Describe the exception"}</FieldLabel>
          <Textarea id="pod-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Left at goods-in, bay 3" maxLength={500} />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button variant="ghost" className="h-11 sm:h-9" onClick={onClose}>Cancel</Button>
        <Button className="h-11 sm:h-9" onClick={() => void submit()} disabled={busy}>Save proof of delivery</Button>
      </DialogFooter>
    </>
  );
}

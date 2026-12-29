import { useState } from "react";
import { Camera } from "lucide-react";
import { useOps } from "@/hooks/use-ops.ts";
import { ASSUMPTIONS } from "@/domain/assumptions.ts";
import { sessionEvidenceStore } from "@/lib/evidence-store.ts";
import { cn } from "@/lib/utils.ts";
import type { Job } from "@/domain/types.ts";

/**
 * Collection evidence: at least one photo before Loaded (R2 decision, stricter
 * than main's code, matching the trading terms). Photos stay in this browser
 * session only; the store records them as not persisted.
 */
export default function CollectionPhotos({ job, className }: { job: Job; className?: string }) {
  const { run } = useOps();
  const [error, setError] = useState<string | null>(null);
  const min = ASSUMPTIONS.collectionPhotoMin.value;
  const count = job.collectionPhotos.length;
  if (job.status !== "at_collection" && count === 0) return null;
  const inputId = `collection-photos-${job.id}`;

  const add = async (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const at = new Date().toISOString();
    for (const f of [...files]) {
      if (!f.type.startsWith("image/") || f.size > ASSUMPTIONS.podPhotoMaxBytes.value) {
        setError(`${f.name}: use an image under ${Math.round(ASSUMPTIONS.podPhotoMaxBytes.value / 1024 / 1024)} MB.`);
        return;
      }
      const photo = await sessionEvidenceStore.put("photo", f, at);
      run({ type: "addCollectionPhoto", jobId: job.id, photo }, "Collection photo added (this session only)");
    }
  };

  return (
    <div className={cn("space-y-2 rounded-xl border p-3", count >= min ? "border-[#4CAF50]/40 bg-[#4CAF50]/5" : "border-[#F59E0B]/50 bg-[#F59E0B]/8", className)}>
      <p className="flex items-center justify-between gap-2 text-sm font-semibold">
        <span>Collection photos</span>
        <span className="text-xs font-medium tabular-nums text-muted-foreground">{count} taken · {min} required</span>
      </p>
      {job.status === "at_collection" ? (
        <>
          <p className="text-xs text-muted-foreground">Photograph the goods as loaded before confirming. Kept in this browser session only.</p>
          <label htmlFor={inputId} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-dashed px-3 text-sm font-medium hover:bg-muted/40">
            <Camera className="size-4" /> Take collection photo
          </label>
          <input id={inputId} type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        </>
      ) : null}
      {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}

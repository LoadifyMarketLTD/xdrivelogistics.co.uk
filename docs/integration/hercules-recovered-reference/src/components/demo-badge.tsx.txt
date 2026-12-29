import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils.ts";

/** Marks content that comes from generated demonstration data. */
export default function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-md bg-xd-warning/20 px-2 text-[11px] font-semibold tracking-wide text-[#8A5A00] uppercase ring-1 ring-xd-warning/30 ring-inset",
        className,
      )}
      title="Generated demonstration data. Not connected to XDrive production systems."
    >
      <FlaskConical className="size-3" />
      Demo data
    </span>
  );
}

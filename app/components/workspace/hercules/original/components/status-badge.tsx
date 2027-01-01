import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import type { Tone } from "../lib/status";
export type { Tone } from "../lib/status";

// Exact seven original Hercules 4179 semantic tones.
const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  warning: "bg-amber-50 text-amber-800 ring-amber-600/25",
  danger: "bg-red-50 text-red-700 ring-red-600/20",
  info: "bg-cyan-50 text-cyan-800 ring-cyan-600/20",
  primary: "bg-blue-50 text-blue-700 ring-blue-600/20",
  neutral: "bg-slate-100 text-slate-600 ring-slate-500/20",
  accent: "bg-orange-50 text-orange-800 ring-orange-600/25",
};

const DOT_CLASSES: Record<Tone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-cyan-500",
  primary: "bg-blue-600",
  neutral: "bg-slate-400",
  accent: "bg-orange-500",
};

export default function StatusBadge({
  tone,
  children,
  className,
  dot = true,
  ariaLabel,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
  ariaLabel?: string;
}) {
  return (
    <span aria-label={ariaLabel}
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 rounded-full", DOT_CLASSES[tone])} /> : null}
      {children}
    </span>
  );
}

import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import type { Tone } from "../lib/status";
export type { Tone } from "../lib/status";

// Exact seven original Hercules 4179 semantic tones.
const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-[#1F7A3D]/10 text-[#1F7A3D] ring-[#1F7A3D]/25",
  warning: "bg-[#F59E0B]/12 text-[#8A5A00] ring-[#F59E0B]/40",
  danger: "bg-[#C62828]/10 text-[#C62828] ring-[#C62828]/25",
  info: "bg-[#0D9488]/10 text-[#0B746B] ring-[#0D9488]/25",
  primary: "bg-[#0E3FA9]/10 text-[#0E3FA9] ring-[#0E3FA9]/25",
  neutral: "bg-[#E5E7EB] text-[#4B5563] ring-[#4B5563]/15",
  accent: "bg-[#F5A300]/14 text-[#0A234F] ring-[#F5A300]/45",
};

const DOT_CLASSES: Record<Tone, string> = {
  success: "bg-[#4CAF50]",
  warning: "bg-[#F59E0B]",
  danger: "bg-[#C62828]",
  info: "bg-[#0D9488]",
  primary: "bg-[#0E3FA9]",
  neutral: "bg-[#4B5563]/60",
  accent: "bg-[#F5A300]",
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
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] leading-[18px] font-semibold whitespace-nowrap ring-1 ring-inset",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 rounded-full", DOT_CLASSES[tone])} /> : null}
      {children}
    </span>
  );
}

import { cn } from "./class-names";

/** Thin progress bar with a tone colour, lighter than the UI Progress. */
export default function ProgressBar({
  value,
  className,
  barClassName,
}: {
  /** 0 to 100 */
  value: number;
  className?: string;
  barClassName?: string;
}) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full bg-primary transition-[width] duration-500", barClassName)}
        style={{ width: `${Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))}%` }}
      />
    </div>
  );
}

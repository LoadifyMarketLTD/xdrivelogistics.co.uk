import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/utils";

/** Standard page padding and width for every console screen. */
export default function PageContainer({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={cn("mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-6 md:px-8", className)} style={style}>
      {children}
    </div>
  );
}

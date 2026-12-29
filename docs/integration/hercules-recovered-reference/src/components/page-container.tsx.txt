import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

/** Standard page padding and width for every console screen. */
export default function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-6 md:px-8", className)}>
      {children}
    </div>
  );
}

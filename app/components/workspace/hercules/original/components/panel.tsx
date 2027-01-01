import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/utils";

/** Consistent white panel with a title row, used for tables and charts. */
export default function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  style,
  as: Tag = "section",
  footer,
  ariaLabel,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  style?: CSSProperties;
  as?: "section" | "article" | "div";
  footer?: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Tag style={style} aria-label={ariaLabel}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        className,
      )}
    >
      {title || description || actions ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-semibold">{title}</h2> : null}
            {description ? (
              <p className="text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
      {footer ? <footer className="border-t px-4 py-3">{footer}</footer> : null}
    </Tag>
  );
}

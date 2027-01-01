import type { ReactNode } from "react";

/** Row markup of the original shipper dashboard lists (src/routes/_app/-components/dashboards/shipper.tsx). */
export function RecordRows({ children }: { children: ReactNode }) {
  return <ul className="divide-y">{children}</ul>;
}

export function RecordRow({ title, detail, trailing, trailingDetail, onOpen }: {
  title: ReactNode;
  detail?: ReactNode;
  trailing?: ReactNode;
  trailingDetail?: ReactNode;
  onOpen?: () => void;
}) {
  const body = (
    <>
      <span className="min-w-0">
        <span className="block whitespace-normal break-words text-sm font-medium">{title}</span>
        {detail ? <span className="block whitespace-normal break-words text-xs text-muted-foreground">{detail}</span> : null}
      </span>
      {trailing !== undefined ? (
        <span className="min-w-0 max-w-[45%] shrink-0 whitespace-normal break-words text-right">
          <span className="block text-sm font-semibold">{trailing}</span>
          {trailingDetail ? <span className="block text-xs text-muted-foreground">{trailingDetail}</span> : null}
        </span>
      ) : null}
    </>
  );
  return (
    <li>
      {onOpen
        ? <button type="button" onClick={onOpen} className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-muted/40">{body}</button>
        : <div className="flex items-center justify-between gap-2 px-4 py-2.5">{body}</div>}
    </li>
  );
}

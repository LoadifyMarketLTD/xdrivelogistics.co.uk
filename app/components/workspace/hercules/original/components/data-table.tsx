import { Fragment, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, SearchX } from "lucide-react";
import { Button } from "./ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import { cn } from "../lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Return a value to make the column sortable. */
  sortValue?: (row: T) => string | number | null;
  align?: "left" | "right";
  className?: string;
};

type SortState = { key: string; dir: "asc" | "desc" } | null;

// Preserve the real legacy row keyboard interaction without activating a row
// when the user is using its nested link, form or explicit action button.
export function dataTableRowKeyActivates(key: string, target: unknown, row: unknown) {
  return target === row && (key === "Enter" || key === " ");
}
export function dataTableRowClickActivates(target: EventTarget | null, row: EventTarget | null) {
  if (target === row) return true;
  const candidate = target as (Element & { parentElement?: Element | null }) | null;
  const element = candidate && typeof candidate.closest === "function" ? candidate : candidate?.parentElement;
  return Boolean(element && !element.closest('button,a[href],input,select,textarea,[role="button"],[role="link"],[contenteditable=true]'));
}

export default function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  pageSize = 12,
  initialSort = null,
  emptyTitle = "Nothing to show",
  emptyDescription = "Try a different search or filter.",
  dense = false,
  pageIndex, onPageIndexChange, renderExpandedRow, renderVisibleActions, boundaryControls = false, resetPageOnSort = true,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  initialSort?: SortState;
  emptyTitle?: string;
  emptyDescription?: string;
  dense?: boolean;
  pageIndex?: number; onPageIndexChange?: (page:number)=>void; renderExpandedRow?: (row:T)=>ReactNode; renderVisibleActions?: (rows:readonly T[])=>ReactNode; boundaryControls?: boolean; resetPageOnSort?: boolean;
}) {
  const [sort, setSort] = useState<SortState>(initialSort);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const col = sort ? columns.find((c) => c.key === sort.key) : undefined;
    if (!sort || !col?.sortValue) return rows;
    const get = col.sortValue;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      if (av === null || bv === null) return av === bv ? 0 : av === null ? 1 : -1;
      return (av < bv ? -1 : av > bv ? 1 : 0) * dir;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.max(0, Math.min(pageIndex ?? page, pages - 1));
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);

  const changePage = (next:number) => { setPage(next); onPageIndexChange?.(next); };
  const toggleSort = (key: string) => {
    setSort((s) =>
      s?.key !== key ? { key, dir: "desc" } : s.dir === "desc" ? { key, dir: "asc" } : null,
    );
    if (resetPageOnSort) changePage(0);
  };

  /** Only rows with expanded content get a second table row. */
  const expandedRow = (row: T) => {
    const content = renderExpandedRow?.(row);
    return content ? <TableRow><TableCell colSpan={columns.length} className="whitespace-normal">{content}</TableCell></TableRow> : null;
  };

  if (rows.length === 0) {
    return (
      <>
      {renderVisibleActions?.(visible)}
      <Empty className="py-14">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
      </>
    );
  }

  return (
    <div className="flex flex-col">
      {renderVisibleActions?.(visible)}
      <Table>
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => (
              <TableHead
                key={col.key}
                data-hercules-table-heading
                aria-sort={col.sortValue ? (sort?.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
                className={cn(
                  "h-9 px-4 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase",
                  col.align === "right" && "text-right",
                  col.className,
                )}
              >
                {col.sortValue ? (
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 uppercase hover:text-foreground",
                      col.align === "right" && "flex-row-reverse",
                    )}
                  >
                    {col.header}
                    {sort?.key === col.key ? (
                      sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
                    ) : (
                      <ChevronsUpDown className="size-3 opacity-40" />
                    )}
                  </button>
                ) : (
                  col.header
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((row) => (
            <Fragment key={rowKey(row)}><TableRow
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? event => { if (dataTableRowClickActivates(event.target,event.currentTarget)) onRowClick(row); } : undefined}
              onKeyDown={onRowClick ? event => { if (dataTableRowKeyActivates(event.key,event.target,event.currentTarget)) { event.preventDefault(); onRowClick(row); } } : undefined}
              className={cn(onRowClick && "cursor-pointer")}
            >
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  className={cn("px-4", dense ? "py-2" : "py-3", col.align === "right" && "text-right", col.className)}
                >
                  {col.cell(row)}
                </TableCell>
              ))}
            </TableRow>{expandedRow(row)}</Fragment>
          ))}
        </TableBody>
      </Table>
      {pages > 1 ? (
        <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            {current * pageSize + 1}–{Math.min((current + 1) * pageSize, sorted.length)} of {sorted.length}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {boundaryControls && <Button variant="ghost" size="sm" disabled={current === 0} onClick={() => changePage(0)}>First</Button>}
            <Button variant="ghost" size="sm" disabled={current === 0} onClick={() => changePage(current - 1)}>
              Previous
            </Button>
            <span className="px-2 tabular-nums">
              {current + 1} / {pages}
            </span>
            <Button variant="ghost" size="sm" disabled={current >= pages - 1} onClick={() => changePage(current + 1)}>
              Next
            </Button>
            {boundaryControls && <Button variant="ghost" size="sm" disabled={current >= pages - 1} onClick={() => changePage(pages - 1)}>Last</Button>}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface Column<Row> {
  title: string;
  /** The cells speak for themselves: the title is only read out. */
  hideTitle?: boolean;
  /** What to sort by; a column without it can't be sorted. */
  value?: (row: Row) => number | string | null;
  cell: (row: Row) => ReactNode;
  /** Text at the start of a row is on the left; figures are on the right. */
  isName?: boolean;
  /** The smallest first when you sort by it: times, ranks, gaps. */
  isLowFirst?: boolean;
  /** Hides the column in a panel narrower than this. */
  className?: string;
}

interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => number | string;
  /** By the title of a column. */
  sort?: { by: string; descending: boolean };
  isPicked?: (row: Row) => boolean;
  onPick?: (row: Row) => void;
  /** What picking a row does, for the button in its first cell. */
  pickLabel?: (row: Row) => string;
}

/** Where there is nothing to say. */
export const None = () => <span className="text-ink-dim">–</span>;

/** Rows of figures that can be sorted, and picked. */
export function DataTable<Row>({ columns, rows, rowKey, sort: initial, isPicked, onPick, pickLabel }: DataTableProps<Row>) {
  const [sort, setSort] = useState(initial);
  const by = sort ? columns.find((c) => c.title === sort.by)?.value : undefined;
  const sorted = by
    ? [...rows].sort((a, b) => {
        const [x, y] = [by(a), by(b)];
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        const order = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
        return sort!.descending ? -order : order;
      })
    : rows;
  return (
    <table className="w-full border-collapse font-figures">
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.title}
              scope="col"
              aria-sort={sort?.by === column.title ? (sort.descending ? "descending" : "ascending") : undefined}
              className={cn(
                "sticky top-0 z-1 bg-background pb-2 pr-edge align-bottom text-note font-medium leading-tight text-ink-dim first:pl-edge last:pr-edge",
                column.isName ? "text-left" : "text-right",
                column.className,
              )}
            >
              {column.value ? (
                <button
                  type="button"
                  onClick={() => setSort({ by: column.title, descending: sort?.by === column.title ? !sort.descending : !(column.isName || column.isLowFirst) })}
                  className={cn("-my-1 min-h-8 hover:text-ink lg:min-h-6", column.isName ? "text-left" : "text-right", sort?.by === column.title && "text-ink")}
                >
                  {column.title}
                  {sort?.by === column.title ? <span aria-hidden="true">{sort.descending ? " ▾" : " ▴"}</span> : null}
                </button>
              ) : column.hideTitle ? (
                <span className="sr-only">{column.title}</span>
              ) : (
                column.title
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => (
          <tr
            key={rowKey(row)}
            onClick={onPick && (() => onPick(row))}
            className={cn(onPick && "cursor-pointer hover:bg-panel", isPicked?.(row) && "bg-panel-raised hover:bg-panel-raised")}
          >
            {columns.map((column, i) => (
              <td
                key={column.title}
                className={cn(
                  "h-[var(--row,32px)] whitespace-nowrap border-t border-panel-line pr-edge first:pl-edge last:pr-edge",
                  column.isName ? "text-left" : "text-right",
                  column.className,
                )}
              >
                {i === 0 && onPick ? (
                  <button
                    type="button"
                    aria-label={pickLabel?.(row)}
                    aria-pressed={isPicked?.(row)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPick(row);
                    }}
                  >
                    {column.cell(row)}
                  </button>
                ) : (
                  column.cell(row)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

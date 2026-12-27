"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Enables sorting on this column. Nulls always sort last. */
  sortValue?: (row: T) => string | number | null;
  align?: "right";
}

interface Sort {
  id: string;
  direction: "asc" | "desc";
}

/** Client-side table with sorting and optional search, for small complete data sets. */
export function DataTable<T>({
  title,
  description,
  columns,
  rows,
  rowKey,
  searchText,
  searchPlaceholder = "Search",
  initialSort,
  toolbar,
}: {
  title: string;
  description?: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  initialSort?: Sort;
  toolbar?: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort | undefined>(initialSort);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered =
      term && searchText ? rows.filter((row) => searchText(row).toLowerCase().includes(term)) : rows;
    const sortValue = columns.find((column) => column.id === sort?.id)?.sortValue;
    if (!sort || !sortValue) return filtered;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const left = sortValue(a);
      const right = sortValue(b);
      if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
      return typeof left === "string" && typeof right === "string"
        ? left.localeCompare(right) * factor
        : (Number(left) - Number(right)) * factor;
    });
  }, [rows, columns, search, searchText, sort]);

  const toggleSort = (id: string) =>
    setSort((current) =>
      current?.id === id
        ? { id, direction: current.direction === "asc" ? "desc" : "asc" }
        : { id, direction: "asc" },
    );

  return (
    <section className="rounded-lg border bg-card" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          {searchText && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-60 pl-8"
              />
            </div>
          )}
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            {columns.map((column) => {
              const isSorted = sort?.id === column.id;
              const Icon = !isSorted ? ChevronsUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
              return (
                <TableHead
                  key={column.id}
                  aria-sort={isSorted ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}
                  className={cn("first:pl-4 last:pr-4", column.align === "right" && "text-right")}
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column.id)}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
                        column.align === "right" && "flex-row-reverse",
                      )}
                    >
                      {column.header}
                      <Icon className={cn("size-3 shrink-0", !isSorted && "opacity-35")} aria-hidden="true" />
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((column) => (
                <TableCell
                  key={column.id}
                  className={cn(
                    "first:pl-4 last:pr-4",
                    column.align === "right" && "text-right tabular-nums",
                  )}
                >
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {visible.length === 0 && (
        <EmptyState title={search ? `Nothing matches “${search}”` : "Nothing to show"}>
          {search ? "Check the spelling or clear the search." : "Try another period or filter."}
        </EmptyState>
      )}
    </section>
  );
}

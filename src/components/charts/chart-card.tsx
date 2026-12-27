"use client";

import { useState, type ReactNode } from "react";
import { ChartColumn, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

/** Card around a chart with a legend and an accessible table view of the same data. */
export function ChartCard({
  title,
  description,
  legend,
  table,
  actions,
  className,
  children,
}: {
  title: string;
  description?: string;
  legend?: { label: string; color: string; line?: boolean }[];
  table: ChartTable;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className={cn("gap-3 rounded-lg ring-border", className)}>
      <CardHeader className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <CardTitle>
            <h2>{title}</h2>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-pressed={showTable}
            aria-label={showTable ? `Show ${title} as chart` : `Show ${title} as table`}
            title={showTable ? "Show as chart" : "Show as table"}
            onClick={() => setShowTable(!showTable)}
          >
            {showTable ? <ChartColumn /> : <Table2 />}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {showTable ? (
          <div className="max-h-96 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {table.columns.map((column, index) => (
                    <TableHead key={column} className={cn(index > 0 && "text-right")}>
                      {column}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row) => (
                  <TableRow key={row[0]}>
                    {row.map((cell, index) => (
                      <TableCell key={index} className={cn(index > 0 && "text-right tabular-nums")}>
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <>
            {legend && (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {legend.map(({ label, color, line }) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn("shrink-0", line ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-[3px]")}
                      style={{ background: color }}
                    />
                    {label}
                  </li>
                ))}
              </ul>
            )}
            {children}
          </>
        )}
      </CardContent>
    </Card>
  );
}

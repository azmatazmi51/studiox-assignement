"use client";

import { useState, type ReactNode } from "react";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRecords } from "@/hooks/use-records";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { formatDay } from "@/lib/date-filters";
import { formatCurrency, formatInteger } from "@/lib/format";
import { SHIFT_LABELS } from "@/lib/planning";
import { cn } from "@/lib/utils";
import type { DeliveryRow, Domain, RecordRows } from "@/types/operations";
import { TablePagination } from "./table-pagination";

interface RecordColumn<T> {
  header: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
}

const PAGE_SIZE = 10;
const text = <T,>(header: string, cell: (row: T) => ReactNode): RecordColumn<T> => ({ header, cell });
const count = <T,>(header: string, value: (row: T) => number): RecordColumn<T> => ({
  header,
  numeric: true,
  cell: (row) => formatInteger(value(row)),
});

const DELIVERY_STATUS: Record<DeliveryRow["status"], string> = {
  ON_TIME: "On time",
  LATE: "Late",
  PENDING: "Pending",
};

const COLUMNS: { [D in Domain]: RecordColumn<RecordRows[D]>[] } = {
  production: [
    text("Product", (row) => row.product),
    text("Shift", (row) => SHIFT_LABELS[row.shift]),
    count("Planned", (row) => row.planned),
    count("Actual", (row) => row.actual),
    count("Defective", (row) => row.defective),
  ],
  equipment: [
    count("Available min", (row) => row.availableMinutes),
    count("Operating min", (row) => row.operatingMinutes),
    count("Downtime min", (row) => row.downtimeMinutes),
    count("Units", (row) => row.totalUnits),
    count("Good units", (row) => row.goodUnits),
  ],
  deliveries: [
    text("Order", (row) => row.orderId),
    text("Customer", (row) => row.customer),
    count("Quantity", (row) => row.quantity),
    text("Ordered", (row) => formatDay(row.orderDate)),
    text("Due", (row) => formatDay(row.expectedDate)),
    text("Result", (row) => (
      <span className={cn(row.status === "LATE" && "font-medium text-critical-ink")}>
        {DELIVERY_STATUS[row.status]}
      </span>
    )),
  ],
  quality: [
    text("Product", (row) => row.product),
    count("Inspected", (row) => row.inspected),
    count("Passed first time", (row) => row.firstPass),
    count("Defective", (row) => row.defective),
    count("Reworked", (row) => row.reworked),
  ],
  inventory: [
    text("Product", (row) => row.product),
    count("Opening", (row) => row.opening),
    count("Received", (row) => row.received),
    count("Issued", (row) => row.issued),
    count("Damaged", (row) => row.damaged),
    count("Closing", (row) => row.closing),
    { header: "Value", numeric: true, cell: (row) => formatCurrency(row.value) },
  ],
};

/** Server-paginated source records behind the charts on the page. */
export function RecordsTable<D extends Domain>(props: {
  domain: D;
  title: string;
  dateLabel?: string;
  factoryId?: string;
  productId?: string;
}) {
  const { query } = useReportingPeriod();
  // A new filter starts again from the first page.
  const scope = JSON.stringify([query, props.factoryId, props.productId]);
  return <RecordsTablePages key={scope} {...props} />;
}

function RecordsTablePages<D extends Domain>({
  domain,
  title,
  dateLabel = "Date",
  factoryId,
  productId,
}: Parameters<typeof RecordsTable<D>>[0]) {
  const { query } = useReportingPeriod();
  const [page, setPage] = useState(1);
  const { data, isError, error, refetch, isPlaceholderData } = useRecords(domain, {
    ...query,
    factoryId,
    productId,
    page,
    pageSize: PAGE_SIZE,
  });
  const columns: RecordColumn<RecordRows[D]>[] = COLUMNS[domain];

  return (
    <section className="rounded-lg border bg-card" aria-label={title}>
      <div className="p-4">
        <h2 className="text-base font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">Newest first</p>
      </div>
      {isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      ) : !data ? (
        <div className="space-y-2 p-4 pt-0" role="status" aria-label="Loading records">
          {Array.from({ length: PAGE_SIZE }, (_, index) => (
            <Skeleton key={index} className="h-8" />
          ))}
        </div>
      ) : data.total === 0 ? (
        <EmptyState title="No records for this selection">Try another period or filter.</EmptyState>
      ) : (
        <>
          <Table className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-4">{dateLabel}</TableHead>
                <TableHead>Factory</TableHead>
                {columns.map((column) => (
                  <TableHead key={column.header} className={cn("last:pr-4", column.numeric && "text-right")}>
                    {column.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="pl-4">{formatDay(row.date)}</TableCell>
                  <TableCell>{row.factoryName}</TableCell>
                  {columns.map((column) => (
                    <TableCell
                      key={column.header}
                      className={cn("last:pr-4", column.numeric && "text-right tabular-nums")}
                    >
                      {column.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination {...data} onChange={setPage} />
        </>
      )}
    </section>
  );
}

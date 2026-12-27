"use client";

import { useState } from "react";
import { History, Lock, Pencil } from "lucide-react";
import { useApp } from "@/components/layout/app-context";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { TablePagination } from "@/components/tables/table-pagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEntries } from "@/hooks/use-entries";
import { useFactory } from "@/hooks/use-factory";
import { formatDay } from "@/lib/date-filters";
import { can } from "@/lib/permissions";
import { ENTRY_WINDOW_DAYS } from "@/lib/planning";
import { cn } from "@/lib/utils";
import type { EntryRecord } from "@/types/entry";
import type { Domain } from "@/types/operations";
import { CorrectSheet } from "./correct-sheet";
import { ENTRY_CONFIG } from "./entry-config";
import { EntryForm } from "./entry-form";
import { HistorySheet } from "./history-sheet";

export function EntryView({ domain, initialDate }: { domain: Domain; initialDate: string }) {
  const { user } = useApp();
  const factory = useFactory();
  const [date, setDate] = useState(initialDate);
  const { title, description, submitLabel } = ENTRY_CONFIG[domain];
  const maySubmit = can(user.role, `submit:${domain}`);
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className={cn("grid items-start gap-4", maySubmit && "xl:grid-cols-[minmax(22rem,2fr)_3fr]")}>
        {maySubmit && (
          <section aria-label={submitLabel} className="rounded-lg border bg-card">
            <h2 className="border-b px-4 py-3 text-base font-medium">{submitLabel}</h2>
            <EntryForm
              key={factory.id}
              domain={domain}
              factoryId={factory.id}
              date={date}
              onDateChange={setDate}
            />
          </section>
        )}
        <EntryTable key={factory.id} domain={domain} factoryId={factory.id} />
      </div>
    </>
  );
}

function EntryTable({ domain, factoryId }: { domain: Domain; factoryId: string }) {
  const { user } = useApp();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<EntryRecord | null>(null);
  const [inspecting, setInspecting] = useState<EntryRecord | null>(null);
  const { data, isError, error, refetch, isPlaceholderData } = useEntries(domain, factoryId, page);
  const { columns } = ENTRY_CONFIG[domain];

  return (
    <section aria-label="Submitted records" className="min-w-0 rounded-lg border bg-card">
      <div className="p-4">
        <h2 className="text-base font-medium">Submitted records</h2>
        <p className="text-sm text-muted-foreground">
          {domain === "deliveries" ? "Open orders, then deliveries" : "Records"} of the last{" "}
          {ENTRY_WINDOW_DAYS} days
        </p>
      </div>
      {isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      ) : !data ? (
        <div role="status" aria-label="Loading records" className="space-y-2 p-4 pt-0">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-9" />
          ))}
        </div>
      ) : data.total === 0 ? (
        <EmptyState title="Nothing submitted yet" />
      ) : (
        <>
          <Table className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                <TableHead className="pl-4">{domain === "deliveries" ? "Order" : "Date"}</TableHead>
                {columns.map((column) => (
                  <TableHead key={column.header} className={cn(column.numeric && "text-right")}>
                    {column.header}
                  </TableHead>
                ))}
                <TableHead className="sticky right-0 bg-muted pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="pl-4">
                    <span className="block">
                      {domain === "deliveries" ? record.title : formatDay(record.day)}
                    </span>
                    <span className="block max-w-44 truncate text-xs text-muted-foreground">
                      {domain === "deliveries" || domain === "equipment" ? record.submittedBy : record.title}
                    </span>
                  </TableCell>
                  {columns.map((column) => (
                    <TableCell
                      key={column.header}
                      className={cn("max-w-44 truncate", column.numeric && "text-right tabular-nums")}
                    >
                      {column.cell(record.values)}
                    </TableCell>
                  ))}
                  <TableCell className="sticky right-0 bg-card pr-4">
                    <span className="flex items-center justify-end gap-1">
                      {record.version > 1 && <span className="text-xs text-muted-foreground">Edited</span>}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`History of ${record.title}, ${formatDay(record.day)}`}
                        title="History"
                        onClick={() => setInspecting(record)}
                      >
                        <History />
                      </Button>
                      {record.locked ? (
                        <span title={record.locked} className="flex size-7 items-center justify-center">
                          <Lock
                            role="img"
                            aria-label={record.locked}
                            className="size-3.5 text-muted-foreground"
                          />
                        </span>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Change ${record.title}, ${formatDay(record.day)}`}
                          title="Change"
                          onClick={() => setEditing(record)}
                        >
                          <Pencil />
                        </Button>
                      )}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination {...data} onChange={setPage} />
        </>
      )}
      <CorrectSheet
        domain={domain}
        record={editing}
        mayVoid={can(user.role, "records:void")}
        onClose={() => setEditing(null)}
      />
      <HistorySheet domain={domain} record={inspecting} onClose={() => setInspecting(null)} />
    </section>
  );
}

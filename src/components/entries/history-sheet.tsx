"use client";

import { useQuery } from "@tanstack/react-query";
import { AuditList } from "@/components/admin/audit-list";
import { useApp } from "@/components/layout/app-context";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { formatDay } from "@/lib/date-filters";
import type { AuditItem } from "@/types/audit";
import type { EntryRecord } from "@/types/entry";
import type { Domain, Paginated } from "@/types/operations";
import { ENTRY_CONFIG } from "./entry-config";

export function HistorySheet({
  domain,
  record,
  onClose,
}: {
  domain: Domain;
  record: EntryRecord | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={record !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:sm:max-w-md">
        {record && (
          <>
            <SheetHeader>
              <SheetTitle>History of {record.title}</SheetTitle>
              <SheetDescription>{formatDay(record.day)}</SheetDescription>
            </SheetHeader>
            <History entityType={ENTRY_CONFIG[domain].entity} entityId={record.id} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function History({ entityType, entityId }: { entityType: string; entityId: string }) {
  const { timeZone } = useApp();
  const query = { entityType, entityId, pageSize: 50 };
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["audit", query],
    queryFn: ({ signal }) => api<Paginated<AuditItem>>("audit-logs", { query, signal }),
  });
  if (isError) return <ErrorState message={error.message} onRetry={() => refetch()} />;
  if (!data) return <Skeleton className="mx-4 h-24" />;
  if (data.items.length === 0) {
    return (
      <EmptyState title="No changes">
        This record came with the initial data and was never changed.
      </EmptyState>
    );
  }
  return <AuditList items={data.items} timeZone={timeZone} />;
}

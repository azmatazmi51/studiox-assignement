"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useApp } from "@/components/layout/app-context";
import { FilterSelect } from "@/components/shared/filter-select";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { TablePagination } from "@/components/tables/table-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { AUDIT_ENTITIES, type AuditItem } from "@/types/audit";
import type { Paginated } from "@/types/operations";
import { AuditList, ENTITY_LABELS } from "./audit-list";

export function AuditView() {
  const { factories, timeZone } = useApp();
  const [factoryId, setFactoryId] = useState<string | null>(null);
  const [entityType, setEntityType] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const query = {
    factoryId: factoryId ?? undefined,
    entityType: entityType ?? undefined,
    page,
    pageSize: 20,
  };
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["audit", query],
    queryFn: ({ signal }) => api<Paginated<AuditItem>>("audit-logs", { query, signal }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader
        title="Audit Log"
        description="Every submission, correction and administrative change. Entries cannot be edited or deleted."
      >
        <FilterSelect
          label="Factory"
          allLabel="All factories"
          options={factories}
          value={factoryId}
          onChange={(value) => {
            setFactoryId(value);
            setPage(1);
          }}
        />
        <FilterSelect
          label="Kind"
          allLabel="All changes"
          options={AUDIT_ENTITIES.map((value) => ({ value, label: ENTITY_LABELS[value] }))}
          value={entityType}
          onChange={(value) => {
            setEntityType(value);
            setPage(1);
          }}
        />
      </PageHeader>
      <section aria-label="Changes" className="rounded-lg border bg-card">
        {isError ? (
          <ErrorState message={error.message} onRetry={() => refetch()} />
        ) : !data ? (
          <div role="status" aria-label="Loading changes" className="space-y-2 p-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        ) : data.total === 0 ? (
          <EmptyState title="No changes recorded">
            {factoryId || entityType
              ? "Clear a filter to see more."
              : "Changes appear here as soon as they are made."}
          </EmptyState>
        ) : (
          <>
            <AuditList items={data.items} timeZone={timeZone} />
            <TablePagination {...data} onChange={setPage} />
          </>
        )}
      </section>
    </>
  );
}

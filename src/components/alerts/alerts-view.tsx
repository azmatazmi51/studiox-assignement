"use client";

import { RefreshCw } from "lucide-react";
import { useApp } from "@/components/layout/app-context";
import { FilterSelect } from "@/components/shared/filter-select";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { TablePagination } from "@/components/tables/table-pagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlerts, useEvaluateAlerts, useMarkAllRead } from "@/hooks/use-alerts";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { ALERT_INFO } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import { ALERT_TYPES } from "@/types/metrics";
import { AlertsTable } from "./alerts-table";

const FILTERS = [
  {
    key: "severity",
    label: "Severity",
    allLabel: "All severities",
    options: [
      { value: "CRITICAL", label: "Critical" },
      { value: "WARNING", label: "Warning" },
    ],
  },
  {
    key: "status",
    label: "Status",
    allLabel: "All statuses",
    options: [
      { value: "OPEN", label: "Open" },
      { value: "ACTIVE", label: "Active" },
      { value: "ACKNOWLEDGED", label: "Acknowledged" },
      { value: "RESOLVED", label: "Resolved" },
    ],
  },
  {
    key: "metricType",
    label: "Type",
    allLabel: "All types",
    options: ALERT_TYPES.map((value) => ({ value, label: ALERT_INFO[value].label })),
  },
  {
    key: "isRead",
    label: "Read state",
    allLabel: "Read and unread",
    options: [
      { value: "false", label: "Unread" },
      { value: "true", label: "Read" },
    ],
  },
];

export function AlertsView() {
  const { factories } = useApp();
  const { query, period, searchParams, setFilter } = useReportingPeriod();
  const read = (key: string) => searchParams.get(key) ?? undefined;
  const { data, isError, error, refetch, isPlaceholderData } = useAlerts(query, {
    severity: read("severity"),
    status: read("status"),
    metricType: read("metricType"),
    isRead: read("isRead"),
    factoryId: read("factoryId"),
    page: Number(read("page") ?? 1) || 1,
    pageSize: 15,
  });
  const evaluate = useEvaluateAlerts(query);
  const markAllRead = useMarkAllRead(query);
  const summary = data?.summary;

  return (
    <>
      <PageHeader
        title="Alerts & Notifications"
        description={`Raised automatically for ${period.label} when a factory misses its limits or its submissions`}
      >
        <Button
          variant="outline"
          disabled={!summary?.unread || markAllRead.isPending}
          onClick={() => markAllRead.mutate(undefined)}
        >
          Mark all read
        </Button>
        <Button
          disabled={evaluate.isPending || period.elapsedDays === 0}
          onClick={() => evaluate.mutate(undefined)}
        >
          <RefreshCw className={cn(evaluate.isPending && "animate-spin motion-reduce:animate-none")} />
          Check now
        </Button>
      </PageHeader>

      <section aria-label="Alert summary" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Open" value={summary?.open ?? "—"} />
        <StatTile label="Critical" value={summary?.critical ?? "—"} hint="Open alerts" />
        <StatTile label="Warning" value={summary?.warning ?? "—"} hint="Open alerts" />
        <StatTile label="Unread" value={summary?.unread ?? "—"} hint="Open alerts" />
        <StatTile label="Resolved" value={summary?.resolved ?? "—"} />
      </section>

      <div className="mb-3 flex flex-wrap gap-2">
        <FilterSelect
          label="Factory"
          allLabel="All factories"
          options={factories}
          value={searchParams.get("factoryId")}
          onChange={(value) => setFilter("factoryId", value)}
        />
        {FILTERS.map(({ key, ...filter }) => (
          <FilterSelect
            key={key}
            {...filter}
            value={searchParams.get(key)}
            onChange={(value) => setFilter(key, value)}
          />
        ))}
      </div>

      <section aria-label="Alerts" className="overflow-hidden rounded-lg border bg-card">
        {isError ? (
          <ErrorState message={error.message} onRetry={() => refetch()} />
        ) : !data ? (
          <div className="space-y-2 p-4" role="status" aria-label="Loading alerts">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-9" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            title={
              data.summary.total === 0 ? `No alerts for ${period.label}` : "No alerts match these filters"
            }
          >
            {data.summary.total === 0
              ? period.type === "custom"
                ? "Select “Check now” to evaluate every factory over this range."
                : "Every factory is within its limits, or the period is too young to judge."
              : "Clear a filter to see more."}
          </EmptyState>
        ) : (
          <div className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
            <AlertsTable alerts={data.items} />
            <TablePagination
              {...data}
              onChange={(page) => setFilter("page", page > 1 ? String(page) : null)}
            />
          </div>
        )}
      </section>
    </>
  );
}

"use client";

import { LinkButton } from "@/components/shared/link-button";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlerts } from "@/hooks/use-alerts";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { AlertsTable } from "./alerts-table";

/** Alerts of one factory for the selected period. */
export function FactoryAlerts({ factoryCode }: { factoryCode: string }) {
  const { query, period, withPeriod } = useReportingPeriod();
  const { data, isError, error, refetch } = useAlerts(query, { factoryId: factoryCode, pageSize: 10 });
  const href = withPeriod("/management/alerts");

  return (
    <section aria-label="Factory alerts" className="overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-base font-medium">Alerts</h2>
          <p className="text-sm text-muted-foreground">
            {data ? `${data.summary.open} open of ${data.total} in ${period.label}` : period.label}
          </p>
        </div>
        <LinkButton
          variant="outline"
          size="sm"
          href={`${href}${href.includes("?") ? "&" : "?"}factoryId=${factoryCode}`}
        >
          View in alerts
        </LinkButton>
      </div>
      {isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} />
      ) : !data ? (
        <div className="space-y-2 p-4 pt-0" role="status" aria-label="Loading alerts">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState title="No alerts in this period">This factory is within all of its limits.</EmptyState>
      ) : (
        <AlertsTable alerts={data.items} showFactory={false} />
      )}
    </section>
  );
}

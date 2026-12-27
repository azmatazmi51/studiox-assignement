"use client";

import { LinkButton } from "@/components/shared/link-button";
import Link from "next/link";
import { HEALTH, HealthBadge } from "@/components/shared/status-badge";
import { DataTable, type Column } from "@/components/tables/data-table";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { METRICS } from "@/lib/metrics";
import { EMPTY_VALUE, formatInteger, formatPercent } from "@/lib/format";
import type { FactoryPerformance } from "@/types/dashboard";
import type { HealthStatus, Kpis, MetricType } from "@/types/metrics";

const STATUS_ORDER: Record<HealthStatus, number> = { critical: 0, warning: 1, healthy: 2, no_data: 3 };

/** A value with a status dot when it needs attention. */
function MetricCell({
  factory,
  metric,
  kpi,
}: {
  factory: FactoryPerformance;
  metric: MetricType;
  kpi: keyof Kpis;
}) {
  const status = factory.metricStatus[metric];
  const needsAttention = status === "warning" || status === "critical";
  const { icon: Icon, label, color } = HEALTH[status];
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {needsAttention && <Icon className="size-3.5" style={{ color }} role="img" aria-label={label} />}
      {METRICS[metric].unit === "days"
        ? (factory.kpis[kpi]?.toFixed(1) ?? EMPTY_VALUE)
        : formatPercent(factory.kpis[kpi])}
    </span>
  );
}

const metricColumn = (header: string, metric: MetricType, kpi: keyof Kpis): Column<FactoryPerformance> => ({
  id: kpi,
  header,
  align: "right",
  sortValue: (factory) => factory.kpis[kpi],
  cell: (factory) => <MetricCell factory={factory} metric={metric} kpi={kpi} />,
});

export function FactoryTable({
  factories,
  isPartial,
}: {
  factories: FactoryPerformance[];
  isPartial: boolean;
}) {
  const { withPeriod } = useReportingPeriod();

  const columns: Column<FactoryPerformance>[] = [
    {
      id: "name",
      header: "Factory",
      sortValue: (factory) => factory.name,
      cell: (factory) => (
        <>
          <Link
            href={withPeriod(`/management/factories/${factory.code}`)}
            className="rounded font-medium outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {factory.name}
          </Link>
          <span className="block text-xs text-muted-foreground">{factory.location}</span>
        </>
      ),
    },
    {
      id: "target",
      header: "Target",
      align: "right",
      sortValue: (factory) => factory.kpis.productionTarget,
      cell: (factory) => formatInteger(factory.kpis.productionTarget),
    },
    {
      id: "actual",
      header: "Actual",
      align: "right",
      sortValue: (factory) => factory.kpis.actualProduction,
      cell: (factory) => formatInteger(factory.kpis.actualProduction),
    },
    {
      id: "reported",
      header: "Reported",
      align: "right",
      sortValue: (factory) => factory.kpis.reportingCoverage,
      cell: (factory) => formatPercent(factory.kpis.reportingCoverage),
    },
    metricColumn("Achievement", "PRODUCTION_ACHIEVEMENT", "productionAchievement"),
    metricColumn("Utilization", "EQUIPMENT_UTILIZATION", "equipmentUtilization"),
    metricColumn("On-time", "ON_TIME_DELIVERY", "onTimeDelivery"),
    metricColumn("First-pass", "FIRST_PASS_YIELD", "firstPassYield"),
    metricColumn("Inv. days", "INVENTORY_DAYS", "inventoryDays"),
    {
      id: "status",
      header: "Status",
      sortValue: (factory) => STATUS_ORDER[factory.status],
      cell: (factory) => <HealthBadge status={factory.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: (factory) => (
        <LinkButton
          variant="ghost"
          size="sm"
          className="text-primary"
          href={withPeriod(`/management/factories/${factory.code}`)}
          aria-label={`View details for ${factory.name}`}
        >
          View
        </LinkButton>
      ),
    },
  ];

  return (
    <DataTable
      title="Factory performance"
      description={`${isPartial ? "Targets are to date. " : ""}Targets cover reported shifts only. Status follows production achievement; icons mark metrics outside their limits.`}
      columns={columns}
      rows={factories}
      rowKey={(factory) => factory.id}
      searchText={(factory) => `${factory.code} ${factory.name} ${factory.location} ${factory.managerName}`}
      searchPlaceholder="Search factory or location"
      initialSort={{ id: "productionAchievement", direction: "asc" }}
    />
  );
}

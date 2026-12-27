"use client";

import Link from "next/link";
import { HealthBadge } from "@/components/shared/status-badge";
import { DataTable, type Column } from "@/components/tables/data-table";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { formatInteger, formatPercent } from "@/lib/format";
import type { FactoryPerformance } from "@/types/dashboard";

const percentColumn = (
  id: "availability" | "performance" | "quality" | "oee",
  header: string,
): Column<FactoryPerformance> => ({
  id,
  header,
  align: "right",
  sortValue: ({ kpis }) => kpis[id],
  cell: ({ kpis }) => formatPercent(kpis[id]),
});

export function OeeTable({ factories }: { factories: FactoryPerformance[] }) {
  const { withPeriod } = useReportingPeriod();
  const columns: Column<FactoryPerformance>[] = [
    {
      id: "name",
      header: "Factory",
      sortValue: (factory) => factory.name,
      cell: (factory) => (
        <Link
          href={withPeriod(`/management/factories/${factory.code}`)}
          className="font-medium hover:text-primary hover:underline"
        >
          {factory.name}
        </Link>
      ),
    },
    {
      id: "machines",
      header: "Machines",
      align: "right",
      sortValue: (factory) => factory.activeMachines,
      cell: (factory) => formatInteger(factory.activeMachines),
    },
    percentColumn("availability", "Availability"),
    percentColumn("performance", "Performance"),
    percentColumn("quality", "Quality"),
    percentColumn("oee", "OEE"),
    {
      id: "downtime",
      header: "Downtime (h)",
      align: "right",
      sortValue: ({ kpis }) => kpis.downtimeHours,
      cell: ({ kpis }) => formatInteger(kpis.downtimeHours),
    },
    {
      id: "status",
      header: "Utilization status",
      cell: (factory) => <HealthBadge status={factory.metricStatus.EQUIPMENT_UTILIZATION} />,
    },
  ];
  return (
    <DataTable
      title="OEE by factory"
      columns={columns}
      rows={factories}
      rowKey={(factory) => factory.id}
      initialSort={{ id: "oee", direction: "asc" }}
    />
  );
}

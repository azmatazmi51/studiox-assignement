import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { CHART_COLORS } from "@/components/charts/chart-colors";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { OeeBreakdown } from "@/components/factories/oee-breakdown";
import { OeeTable } from "@/components/factories/oee-table";
import { DimensionFilters } from "@/components/shared/dimension-filters";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { RecordsTable } from "@/components/tables/records-table";
import { formatInteger } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getOperationsReport } from "@/services/operations.service";

export const metadata: Metadata = { title: "Equipment & OEE" };

export default async function EquipmentPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok)
    return <InvalidFilters message={params.message} resetHref="/management/analytics/equipment" />;
  const { period, cards, kpis, trend, factories, thresholds } = await getOperationsReport(
    "equipment",
    params.query,
    { factoryId: params.query.factoryId },
  );

  return (
    <>
      <PageHeader
        title="Equipment & OEE"
        description={`${formatInteger(kpis.downtimeHours)} machine hours of downtime in ${period.label}`}
      >
        <DimensionFilters />
        <ExportButton report="equipment" factoryId={params.query.factoryId} />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <KpiCard key={card.key} card={card} period={period} />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <TrendCard
              className="min-w-0 xl:col-span-2"
              title="Utilization and OEE"
              description="OEE also accounts for speed losses and defects"
              points={trend.points}
              unit="percent"
              series={[
                {
                  key: "equipmentUtilization",
                  label: "Equipment utilization",
                  color: CHART_COLORS.series[0],
                },
                { key: "oee", label: "OEE", color: CHART_COLORS.series[1] },
              ]}
              height={340}
            />
            <OeeBreakdown kpis={kpis} />
          </div>
          <FactoryMetricChart
            factories={factories}
            metric="EQUIPMENT_UTILIZATION"
            threshold={thresholds.EQUIPMENT_UTILIZATION}
          />
          <OeeTable factories={factories} />
          <RecordsTable
            domain="equipment"
            title="Daily equipment records"
            factoryId={params.query.factoryId}
          />
        </div>
      )}
    </>
  );
}

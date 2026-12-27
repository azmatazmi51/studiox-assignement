import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { CHART_COLORS } from "@/components/charts/chart-colors";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { ProductTable } from "@/components/factories/product-table";
import { DimensionFilters } from "@/components/shared/dimension-filters";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { RecordsTable } from "@/components/tables/records-table";
import { formatInteger, formatPercent } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getOperationsReport } from "@/services/operations.service";

export const metadata: Metadata = { title: "Quality Management" };

export default async function QualityPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok)
    return <InvalidFilters message={params.message} resetHref="/management/analytics/quality" />;
  const { factoryId, productId } = params.query;
  const { period, cards, kpis, trend, factories, products, thresholds } = await getOperationsReport(
    "quality",
    params.query,
    params.query,
  );

  return (
    <>
      <PageHeader title="Quality Management" description={`First inspection results for ${period.label}`}>
        <DimensionFilters withProduct />
        <ExportButton report="quality" factoryId={factoryId} productId={productId} />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <KpiCard key={card.key} card={card} period={period} />
            ))}
            <StatTile label="Units inspected" value={formatInteger(kpis.inspectedUnits)} />
            <StatTile
              label="Defective units"
              value={formatInteger(kpis.defectiveUnits)}
              hint={`${formatPercent(kpis.defectRate)} of production`}
            />
            <StatTile
              label="Reworked units"
              value={formatInteger(kpis.reworkedUnits)}
              hint="Repaired after first inspection"
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-5">
            <TrendCard
              className="min-w-0 xl:col-span-3"
              title="First-pass yield trend"
              points={trend.points}
              unit="percent"
              series={[{ key: "firstPassYield", label: "First-pass yield", color: CHART_COLORS.series[0] }]}
              target={{ value: thresholds.FIRST_PASS_YIELD.target, label: "Target" }}
              height={340}
            />
            <FactoryMetricChart
              className="min-w-0 xl:col-span-2"
              factories={factories.filter((factory) => factory.kpis.inspectedUnits > 0)}
              metric="FIRST_PASS_YIELD"
              threshold={thresholds.FIRST_PASS_YIELD}
            />
          </div>
          <ProductTable products={products} view="quality" />
          <RecordsTable
            domain="quality"
            title="Inspection records"
            factoryId={factoryId}
            productId={productId}
          />
        </div>
      )}
    </>
  );
}

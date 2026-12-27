import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { ProductChart } from "@/components/charts/product-chart";
import { ProductionChart } from "@/components/charts/production-chart";
import { ProductionTrendCard } from "@/components/charts/production-trend-card";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { DimensionFilters } from "@/components/shared/dimension-filters";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { RecordsTable } from "@/components/tables/records-table";
import { formatInteger, formatPercent } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getOperationsReport } from "@/services/operations.service";

export const metadata: Metadata = { title: "Production Analytics" };

export default async function ProductionPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok)
    return <InvalidFilters message={params.message} resetHref="/management/analytics/production" />;
  const { factoryId, productId } = params.query;
  const { period, cards, kpis, trend, factories, products, thresholds } = await getOperationsReport(
    "production",
    params.query,
    params.query,
  );

  return (
    <>
      <PageHeader title="Production Analytics" description={`Output against plan for ${period.label}`}>
        <DimensionFilters withProduct />
        <ExportButton report="production" factoryId={factoryId} productId={productId} />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <KpiCard key={card.key} card={card} period={period} />
            ))}
            <StatTile
              label="Shortfall"
              value={formatInteger(kpis.productionShortfall)}
              hint="Units below target, net of surplus"
            />
            <StatTile
              label="Defect rate"
              value={formatPercent(kpis.defectRate)}
              hint={`${formatInteger(kpis.defectiveUnits)} defective, ${formatInteger(kpis.reworkedUnits)} reworked`}
            />
          </div>
          <ProductionChart
            points={trend.points}
            granularity={trend.granularity}
            isPartial={period.isPartial}
          />
          <ProductionTrendCard
            key={[period.start, period.end, factoryId, productId].join(":")}
            period={period}
            initial={trend}
            factoryId={factoryId}
            productId={productId}
          />
          <div className="grid gap-4 xl:grid-cols-2">
            <ProductChart className="min-w-0" products={products} />
            <FactoryMetricChart
              className="min-w-0"
              factories={factories.filter((factory) => factory.kpis.productionTarget > 0)}
              metric="PRODUCTION_ACHIEVEMENT"
              threshold={thresholds.PRODUCTION_ACHIEVEMENT}
            />
          </div>
          <RecordsTable
            domain="production"
            title="Daily production records"
            factoryId={factoryId}
            productId={productId}
          />
        </div>
      )}
    </>
  );
}

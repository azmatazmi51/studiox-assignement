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
import { formatCurrency } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getOperationsReport } from "@/services/operations.service";

export const metadata: Metadata = { title: "Inventory Management" };

export default async function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok)
    return <InvalidFilters message={params.message} resetHref="/management/analytics/inventory" />;
  const { factoryId, productId } = params.query;
  const { period, cards, kpis, trend, factories, products, thresholds } = await getOperationsReport(
    "inventory",
    params.query,
    params.query,
  );
  const excess = factories.filter(
    ({ metricStatus }) =>
      metricStatus.INVENTORY_DAYS === "warning" || metricStatus.INVENTORY_DAYS === "critical",
  ).length;

  return (
    <>
      <PageHeader title="Inventory Management" description={`Finished goods on hand during ${period.label}`}>
        <DimensionFilters withProduct />
        <ExportButton report="inventory" factoryId={factoryId} productId={productId} />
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
              label="Average inventory value"
              value={formatCurrency(kpis.averageInventoryValue)}
              hint="Mean of daily closing stock"
            />
            <StatTile
              label="Cost of goods sold"
              value={formatCurrency(kpis.costOfGoodsSold)}
              hint="Units issued at unit cost"
            />
            <StatTile
              label="Factories with excess stock"
              value={excess}
              hint={`More than ${thresholds.INVENTORY_DAYS.warning} days on hand`}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-5">
            <TrendCard
              className="min-w-0 xl:col-span-3"
              title="Inventory days trend"
              description="Lower is better"
              points={trend.points}
              unit="days"
              series={[{ key: "inventoryDays", label: "Inventory days", color: CHART_COLORS.series[0] }]}
              target={{ value: thresholds.INVENTORY_DAYS.target, label: "Target" }}
              height={340}
            />
            <FactoryMetricChart
              className="min-w-0 xl:col-span-2"
              factories={factories.filter((factory) => factory.kpis.inventoryDays !== null)}
              metric="INVENTORY_DAYS"
              threshold={thresholds.INVENTORY_DAYS}
            />
          </div>
          <ProductTable products={products} view="inventory" />
          <RecordsTable
            domain="inventory"
            title="Daily stock snapshots"
            factoryId={factoryId}
            productId={productId}
          />
        </div>
      )}
    </>
  );
}

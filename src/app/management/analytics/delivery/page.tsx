import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { CHART_COLORS } from "@/components/charts/chart-colors";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { DimensionFilters } from "@/components/shared/dimension-filters";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatTile } from "@/components/shared/stat-tile";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { RecordsTable } from "@/components/tables/records-table";
import { formatDay } from "@/lib/date-filters";
import { formatInteger } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getDeliveryBacklog, getOperationsReport } from "@/services/operations.service";

export const metadata: Metadata = { title: "Delivery Performance" };

export default async function DeliveryPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok)
    return <InvalidFilters message={params.message} resetHref="/management/analytics/delivery" />;
  const filter = { factoryId: params.query.factoryId };
  const [{ period, cards, kpis, trend, factories, thresholds }, backlog] = await Promise.all([
    getOperationsReport("deliveries", params.query, filter),
    getDeliveryBacklog(params.query, filter),
  ]);

  return (
    <>
      <PageHeader title="Delivery Performance" description={`Orders delivered in ${period.label}`}>
        <DimensionFilters />
        <ExportButton report="deliveries" factoryId={filter.factoryId} />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <KpiCard key={card.key} card={card} period={period} />
            ))}
            <StatTile label="Orders delivered" value={formatInteger(kpis.deliveredOrders)} />
            <StatTile label="Delivered late" value={formatInteger(kpis.lateOrders)} />
            <StatTile
              label="Orders still open"
              value={formatInteger(backlog.openOrders)}
              hint={`${formatInteger(backlog.overdueOrders)} past due on ${formatDay(period.effectiveEnd)}`}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-5">
            <TrendCard
              className="min-w-0 xl:col-span-3"
              title="On-time delivery trend"
              points={trend.points}
              unit="percent"
              series={[{ key: "onTimeDelivery", label: "On-time delivery", color: CHART_COLORS.series[0] }]}
              target={{ value: thresholds.ON_TIME_DELIVERY.target, label: "Target" }}
              height={340}
            />
            <FactoryMetricChart
              className="min-w-0 xl:col-span-2"
              factories={factories}
              metric="ON_TIME_DELIVERY"
              threshold={thresholds.ON_TIME_DELIVERY}
            />
          </div>
          <RecordsTable
            domain="deliveries"
            title="Delivered orders"
            dateLabel="Delivered"
            factoryId={filter.factoryId}
          />
        </div>
      )}
    </>
  );
}

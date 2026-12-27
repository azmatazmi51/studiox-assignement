import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import { FactoryMetricChart } from "@/components/charts/factory-metric-chart";
import { ProductionChart } from "@/components/charts/production-chart";
import { ProductionTrendCard } from "@/components/charts/production-trend-card";
import { KpiGrid } from "@/components/dashboard/kpi-card";
import { OperationalPerformance } from "@/components/dashboard/operational-performance";
import { FactoryTable } from "@/components/factories/factory-table";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { TodaySubmissions } from "@/components/dashboard/today-submissions";
import { DEFAULT_TIMEZONE, todayInTimezone } from "@/lib/date-filters";
import { listAudit } from "@/services/audit.service";
import { getDaySubmissions } from "@/services/submission.service";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { formatInteger } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getDashboardOverview } from "@/services/dashboard.service";

export const metadata: Metadata = { title: "Executive Overview" };

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePortal("management");
  const params = await readReportParams(searchParams);
  if (!params.ok) return <InvalidFilters message={params.message} resetHref="/management/overview" />;

  const timeZone = process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE;
  const today = todayInTimezone(timeZone);
  const [overview, submissions, activity] = await Promise.all([
    getDashboardOverview(params.query),
    getDaySubmissions({ start: today, end: today }),
    listAudit({}, { page: 1, pageSize: 6 }),
  ]);
  const { period, thresholds, cards, trend, factories, statusCounts, kpis, fullPeriodTarget } = overview;

  return (
    <>
      <PageHeader
        title="Executive Overview"
        description={
          period.elapsedDays > 0 && (
            <>
              {statusCounts.healthy} of {factories.length} factories on target
              {statusCounts.warning > 0 && `, ${statusCounts.warning} in warning`}
              {statusCounts.critical > 0 && `, ${statusCounts.critical} critical`}.{" "}
              {formatInteger(kpis.actualProduction)} of {formatInteger(fullPeriodTarget)} units built against
              the full {period.label} target.
            </>
          )
        }
      >
        <ExportButton report="overview" />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <KpiGrid cards={cards} period={period} />
          <div className="grid items-start gap-4 xl:grid-cols-5">
            <TodaySubmissions className="min-w-0 xl:col-span-3" day={today} factories={submissions} />
            <RecentActivity className="min-w-0 xl:col-span-2" items={activity.items} timeZone={timeZone} />
          </div>
          <div className="grid gap-4 xl:grid-cols-5">
            <div className="flex min-w-0 flex-col gap-4 xl:col-span-3">
              <ProductionChart
                className="flex-1"
                points={trend.points}
                granularity={trend.granularity}
                isPartial={period.isPartial}
              />
            </div>
            <FactoryMetricChart
              className="min-w-0 xl:col-span-2"
              title="Production achievement by factory"
              factories={factories}
              metric="PRODUCTION_ACHIEVEMENT"
              threshold={thresholds.PRODUCTION_ACHIEVEMENT}
            />
          </div>
          <ProductionTrendCard key={`${period.start}:${period.end}`} period={period} initial={trend} />
          <OperationalPerformance points={trend.points} thresholds={thresholds} />
          <FactoryTable factories={factories} isPartial={period.isPartial} />
        </div>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { ProductionTrendCard } from "@/components/charts/production-trend-card";
import { KpiGrid } from "@/components/dashboard/kpi-card";
import { OperationalPerformance } from "@/components/dashboard/operational-performance";
import { OeeBreakdown } from "@/components/factories/oee-breakdown";
import { ReportRecords } from "@/components/factory/report-records";
import { ShiftTable } from "@/components/factory/shift-table";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { requireFactory } from "@/lib/factory-page";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getFactoryDetail } from "@/services/factory.service";
import { getShiftSummary } from "@/services/factory-portal.service";

export const metadata: Metadata = { title: "Reports" };

export default async function FactoryReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const [{ factory }, params] = await Promise.all([
    requireFactory((await searchParams).factoryId, "/factory/reports"),
    readReportParams(searchParams),
  ]);
  if (!params.ok) return <InvalidFilters message={params.message} resetHref="/factory/reports" />;
  const [detail, shifts] = await Promise.all([
    getFactoryDetail(factory.id, params.query),
    getShiftSummary(params.query, factory.id),
  ]);
  const { period, cards, trend, thresholds } = detail;
  return (
    <>
      <PageHeader title="Reports" description={`${factory.name}, ${period.label}`}>
        <ExportButton report="overview" factoryId={factory.code} />
      </PageHeader>
      {period.elapsedDays === 0 ? (
        <NoPeriodData label={period.label} />
      ) : (
        <div className="space-y-4">
          <KpiGrid cards={cards} period={period} />
          <div className="grid gap-4 xl:grid-cols-3">
            <ProductionTrendCard
              key={`${factory.id}:${period.start}:${period.end}`}
              className="min-w-0 xl:col-span-2"
              period={period}
              initial={trend}
              factoryId={factory.code}
            />
            <OeeBreakdown kpis={detail.factory.kpis} />
          </div>
          <OperationalPerformance points={trend.points} thresholds={thresholds} />
          <ShiftTable shifts={shifts} />
          <ReportRecords factoryId={factory.code} />
        </div>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { requirePortal } from "@/lib/page-auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { FactoryAlerts } from "@/components/alerts/factory-alerts";
import { ProductChart } from "@/components/charts/product-chart";
import { ProductionChart } from "@/components/charts/production-chart";
import { ProductionTrendCard } from "@/components/charts/production-trend-card";
import { KpiGrid } from "@/components/dashboard/kpi-card";
import { OperationalPerformance } from "@/components/dashboard/operational-performance";
import { FactoryInfo } from "@/components/factories/factory-info";
import { OeeBreakdown } from "@/components/factories/oee-breakdown";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { HealthBadge } from "@/components/shared/status-badge";
import { InvalidFilters, NoPeriodData } from "@/components/shared/states";
import { toSearchParams } from "@/lib/api-client";
import { NotFoundError } from "@/lib/errors";
import { formatInteger } from "@/lib/format";
import { readReportParams, type SearchParams } from "@/lib/page-params";
import { getFactory, getFactoryDetail } from "@/services/factory.service";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}

async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requirePortal("management");
  const { id } = await params;
  return { title: (await orNotFound(getFactory(id))).name };
}

export default async function FactoryPage({ params, searchParams }: Props) {
  await requirePortal("management");
  const [{ id }, filters] = await Promise.all([params, readReportParams(searchParams)]);
  if (!filters.ok)
    return <InvalidFilters message={filters.message} resetHref={`/management/factories/${id}`} />;

  const { period, startDate, endDate } = filters.query;
  const detail = await orNotFound(getFactoryDetail(id, filters.query));
  const { factory, cards, trend, products, thresholds } = detail;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
        <Link
          href={`/management/factories?${toSearchParams({ period, startDate, endDate })}`}
          className="rounded outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Factories
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <span aria-current="page">{factory.code}</span>
      </nav>
      <PageHeader title={factory.name} description={factory.location}>
        <HealthBadge status={factory.status} />
        <ExportButton report="overview" factoryId={factory.code} />
      </PageHeader>
      <FactoryInfo factory={factory} />
      {detail.period.elapsedDays === 0 ? (
        <NoPeriodData label={detail.period.label} />
      ) : (
        <div className="space-y-4">
          <KpiGrid cards={cards} period={detail.period} />
          {factory.kpis.productionShortfall > 0 && (
            <p className="text-sm text-muted-foreground">
              {formatInteger(factory.kpis.productionShortfall)} units behind the target
              {detail.period.isPartial && " to date"}. Full {detail.period.label} target:{" "}
              {formatInteger(factory.fullPeriodTarget)} units.
            </p>
          )}
          <div className="grid gap-4 xl:grid-cols-3">
            <ProductionChart
              className="min-w-0 xl:col-span-2"
              points={trend.points}
              granularity={trend.granularity}
              isPartial={detail.period.isPartial}
            />
            <OeeBreakdown kpis={factory.kpis} />
          </div>
          <ProductionTrendCard
            key={`${detail.period.start}:${detail.period.end}`}
            period={detail.period}
            initial={trend}
            factoryId={factory.code}
          />
          <OperationalPerformance points={trend.points} thresholds={thresholds} />
          <ProductChart products={products} />
          <FactoryAlerts factoryCode={factory.code} />
        </div>
      )}
    </>
  );
}

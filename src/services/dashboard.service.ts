import type { DashboardOverview, TrendSeries } from "@/types/dashboard";
import type { HealthStatus } from "@/types/metrics";
import type { Granularity, PeriodQuery } from "@/types/reporting";
import { calculateKpis } from "./kpi.service";
import {
  OVERVIEW_CARDS,
  buildCards,
  getFactoryPerformance,
  getTrend,
  resolveFilter,
  type DimensionFilter,
} from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";

export async function getDashboardOverview(
  query: PeriodQuery,
  rawFilter: DimensionFilter = {},
): Promise<DashboardOverview> {
  const [context, thresholds, filter] = await Promise.all([
    resolvePeriodContext(query),
    getThresholds(),
    resolveFilter(rawFilter),
  ]);
  const [performance, trend] = await Promise.all([
    getFactoryPerformance(context, thresholds, filter),
    getTrend(context.period, filter),
  ]);

  const kpis = calculateKpis(performance.current);
  const previousKpis = performance.previous ? calculateKpis(performance.previous) : null;
  const statusCounts: Record<HealthStatus, number> = {
    healthy: 0,
    warning: 0,
    critical: 0,
    no_data: 0,
  };
  for (const factory of performance.factories) statusCounts[factory.status] += 1;

  return {
    period: context.period,
    thresholds,
    cards: buildCards(OVERVIEW_CARDS, performance, trend, thresholds),
    kpis,
    previousKpis,
    fullPeriodTarget: performance.fullPeriodTarget,
    trend,
    factories: performance.factories,
    statusCounts,
  };
}

export async function getProductionTrend(
  query: PeriodQuery,
  rawFilter: DimensionFilter = {},
  granularity?: Granularity,
): Promise<TrendSeries> {
  const [{ period }, filter] = await Promise.all([resolvePeriodContext(query), resolveFilter(rawFilter)]);
  return getTrend(period, filter, granularity);
}

export async function getFactoryComparison(query: PeriodQuery, rawFilter: DimensionFilter = {}) {
  const [context, thresholds, filter] = await Promise.all([
    resolvePeriodContext(query),
    getThresholds(),
    resolveFilter(rawFilter),
  ]);
  const { factories } = await getFactoryPerformance(context, thresholds, filter);
  return { period: context.period, thresholds, factories };
}

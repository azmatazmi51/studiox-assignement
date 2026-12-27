/** Shared building blocks for the dashboard, factory and operations services. */
import { prisma } from "@/lib/prisma";
import { buildBuckets, dbToDay } from "@/lib/date-filters";
import { classifyMetric } from "@/lib/metrics";
import { NotFoundError } from "@/lib/errors";
import {
  METRIC_TYPES,
  type HealthStatus,
  type Kpis,
  type MetricSums,
  type MetricType,
  type Thresholds,
} from "@/types/metrics";
import type {
  FactoryPerformance,
  KpiCardData,
  KpiKey,
  ProductPerformance,
  TrendSeries,
} from "@/types/dashboard";
import type { FactorySummary } from "@/types/factory";
import type { Granularity, ReportingPeriod } from "@/types/reporting";
import { EMPTY_SUMS, calculateKpis, combineFactories, compare } from "./kpi.service";
import { fetchMetricSums, fetchTargets } from "./metrics.repository";
import type { PeriodContext } from "./period.service";

export interface DimensionFilter {
  factoryId?: string;
  productId?: string;
}

const elapsedRange = (period: ReportingPeriod) => ({
  start: period.start,
  end: period.effectiveEnd,
});

const METRIC_KPI: Record<MetricType, keyof Kpis> = {
  PRODUCTION_ACHIEVEMENT: "productionAchievement",
  EQUIPMENT_UTILIZATION: "equipmentUtilization",
  ON_TIME_DELIVERY: "onTimeDelivery",
  FIRST_PASS_YIELD: "firstPassYield",
  INVENTORY_DAYS: "inventoryDays",
};

export const metricValue = (kpis: Kpis, metric: MetricType) => kpis[METRIC_KPI[metric]];

/** Accepts either the database id or the public code/SKU, and rejects unknown values. */
export async function resolveFilter(filter: DimensionFilter): Promise<DimensionFilter> {
  const [factory, product] = await Promise.all([
    filter.factoryId
      ? prisma.factory.findFirst({
          where: { OR: [{ id: filter.factoryId }, { code: filter.factoryId }] },
          select: { id: true },
        })
      : undefined,
    filter.productId
      ? prisma.product.findFirst({
          where: { OR: [{ id: filter.productId }, { sku: filter.productId }] },
          select: { id: true },
        })
      : undefined,
  ]);
  if (factory === null) throw new NotFoundError("Factory", filter.factoryId!);
  if (product === null) throw new NotFoundError("Product", filter.productId!);
  return { factoryId: factory?.id, productId: product?.id };
}

export async function listFactories(filter: DimensionFilter = {}): Promise<FactorySummary[]> {
  const rows = await prisma.factory.findMany({
    where: { id: filter.factoryId },
    orderBy: { code: "asc" },
    omit: { createdAt: true, updatedAt: true },
  });
  return rows.map((row) => ({ ...row, commissionedOn: dbToDay(row.commissionedOn) }));
}

export interface PerformanceResult {
  factories: FactoryPerformance[];
  current: MetricSums;
  /** The part of `current` that is compared with `previous`. */
  comparable: MetricSums;
  previous: MetricSums | null;
  fullPeriodTarget: number;
}

/** Per-factory results for a period plus the company totals behind them. */
export async function getFactoryPerformance(
  { period, hasPrevious, comparable }: PeriodContext,
  thresholds: Thresholds,
  filter: DimensionFilter = {},
): Promise<PerformanceResult> {
  const base = { groupBy: "factory", ...filter } as const;

  const [factories, current, finished, previous, fullTargets] = await Promise.all([
    listFactories(filter),
    // elapsedDays is 0 for a period that has not started: there is nothing to measure.
    period.elapsedDays > 0
      ? fetchMetricSums({ ...base, ranges: [elapsedRange(period)] })
      : new Map<string, MetricSums>(),
    hasPrevious && comparable ? fetchMetricSums({ ...base, ranges: [comparable] }) : null,
    hasPrevious && period.elapsedDays > 0 ? fetchMetricSums({ ...base, ranges: [period.previous] }) : null,
    fetchTargets({ ...base, ranges: [{ start: period.start, end: period.end }] }),
  ]);

  return {
    factories: factories.map((factory) => {
      const kpis = calculateKpis(current.get(factory.id) ?? EMPTY_SUMS);
      const before = previous?.get(factory.id);
      const metricStatus = Object.fromEntries(
        METRIC_TYPES.map((metric) => [
          metric,
          classifyMetric(metric, metricValue(kpis, metric), thresholds[metric]),
        ]),
      ) as Record<MetricType, HealthStatus>;
      return {
        ...factory,
        kpis,
        fullPeriodTarget: Math.round(fullTargets.get(factory.id) ?? 0),
        previousAchievement: before ? calculateKpis(before).productionAchievement : null,
        metricStatus,
        status: metricStatus.PRODUCTION_ACHIEVEMENT,
      };
    }),
    current: combineFactories([...current.values()]),
    comparable: combineFactories([...(finished ?? current).values()]),
    previous: previous ? combineFactories([...previous.values()]) : null,
    fullPeriodTarget: Math.round([...fullTargets.values()].reduce((sum, value) => sum + value, 0)),
  };
}

export async function getTrend(
  period: ReportingPeriod,
  filter: DimensionFilter = {},
  granularity: Granularity = period.granularity,
): Promise<TrendSeries> {
  if (period.elapsedDays === 0) return { granularity, points: [] };
  const buckets = buildBuckets(elapsedRange(period), granularity);
  const sums = await fetchMetricSums({
    ranges: buckets,
    groupBy: "bucket",
    ...filter,
  });
  return {
    granularity,
    points: buckets.map((bucket, index) => ({
      ...bucket,
      kpis: calculateKpis(sums.get(String(index)) ?? EMPTY_SUMS),
    })),
  };
}

export async function getProductPerformance(
  period: ReportingPeriod,
  thresholds: Thresholds,
  filter: DimensionFilter = {},
): Promise<ProductPerformance[]> {
  if (period.elapsedDays === 0) return [];
  const [products, sums] = await Promise.all([
    prisma.product.findMany({
      select: { id: true, sku: true, name: true, category: true },
      orderBy: { sku: "asc" },
    }),
    fetchMetricSums({
      ranges: [elapsedRange(period)],
      groupBy: "product",
      ...filter,
    }),
  ]);
  return products
    .filter((product) => sums.has(product.id))
    .map((product) => {
      const kpis = calculateKpis(sums.get(product.id)!);
      return {
        ...product,
        kpis,
        status: classifyMetric(
          "PRODUCTION_ACHIEVEMENT",
          kpis.productionAchievement,
          thresholds.PRODUCTION_ACHIEVEMENT,
        ),
      };
    })
    .sort((a, b) => b.kpis.actualProduction - a.kpis.actualProduction);
}

const CARD_LABELS: Record<KpiKey, string> = {
  totalProduction: "Total production",
  productionAchievement: "Production achievement",
  equipmentUtilization: "Equipment utilization",
  onTimeDelivery: "On-time delivery",
  firstPassYield: "First-pass yield",
  inventoryDays: "Inventory days",
  oee: "OEE",
  availability: "Availability",
  performance: "Performance",
  quality: "Quality",
};

const CARD_METRIC: Partial<Record<KpiKey, MetricType>> = {
  totalProduction: "PRODUCTION_ACHIEVEMENT",
  productionAchievement: "PRODUCTION_ACHIEVEMENT",
  equipmentUtilization: "EQUIPMENT_UTILIZATION",
  onTimeDelivery: "ON_TIME_DELIVERY",
  firstPassYield: "FIRST_PASS_YIELD",
  inventoryDays: "INVENTORY_DAYS",
};

export const OVERVIEW_CARDS: KpiKey[] = [
  "totalProduction",
  "productionAchievement",
  "equipmentUtilization",
  "onTimeDelivery",
  "firstPassYield",
  "inventoryDays",
];

/** Builds KPI cards: value, target, change against the previous period and sparkline. */
export function buildCards(
  keys: KpiKey[],
  performance: Pick<PerformanceResult, "current" | "comparable" | "previous">,
  trend: TrendSeries,
  thresholds: Thresholds,
): KpiCardData[] {
  const read = (source: Kpis, key: KpiKey): number | null =>
    key === "totalProduction" ? source.actualProduction : source[key];

  const kpis = calculateKpis(performance.current);
  const comparable = calculateKpis(performance.comparable);
  const previous = performance.previous && calculateKpis(performance.previous);

  return keys.map((key) => {
    const metric = CARD_METRIC[key];
    const hasProduction = kpis.productionTarget > 0 || kpis.actualProduction > 0;
    const value = key === "totalProduction" && !hasProduction ? null : read(kpis, key);
    const statusValue = key === "totalProduction" ? kpis.productionAchievement : value;
    return {
      key,
      label: CARD_LABELS[key],
      unit: key === "totalProduction" ? "units" : key === "inventoryDays" ? "days" : "percent",
      value,
      target:
        key === "totalProduction" ? kpis.productionTarget || null : metric ? thresholds[metric].target : null,
      ...compare(value === null ? null : read(comparable, key), previous && read(previous, key)),
      higherIsBetter: key !== "inventoryDays",
      status: metric ? classifyMetric(metric, statusValue, thresholds[metric]) : "no_data",
      sparkline: trend.points.map((point) => read(point.kpis, key)),
    };
  });
}

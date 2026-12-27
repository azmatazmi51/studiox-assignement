import type { HealthStatus, Kpis, MetricType, Thresholds } from "./metrics";
import type { Bucket, Granularity, ReportingPeriod } from "./reporting";
import type { FactorySummary } from "./factory";

export type KpiKey =
  | "totalProduction"
  | "productionAchievement"
  | "equipmentUtilization"
  | "onTimeDelivery"
  | "firstPassYield"
  | "inventoryDays"
  | "oee"
  | "availability"
  | "performance"
  | "quality";

export interface KpiCardData {
  key: KpiKey;
  label: string;
  unit: "units" | "percent" | "days";
  value: number | null;
  target: number | null;
  /** Absolute difference from the previous comparable period (pp for percentages). */
  difference: number | null;
  /** Relative change from the previous comparable period, in percent. */
  changePercent: number | null;
  higherIsBetter: boolean;
  status: HealthStatus;
  sparkline: (number | null)[];
}

export interface TrendPoint extends Bucket {
  kpis: Kpis;
}

export interface TrendSeries {
  granularity: Granularity;
  points: TrendPoint[];
}

export interface FactoryPerformance extends FactorySummary {
  kpis: Kpis;
  /** Target for the whole period, including days that have not happened yet. */
  fullPeriodTarget: number;
  previousAchievement: number | null;
  metricStatus: Record<MetricType, HealthStatus>;
  /** Production achievement drives the overall status. */
  status: HealthStatus;
}

export interface ProductPerformance {
  id: string;
  sku: string;
  name: string;
  category: string;
  kpis: Kpis;
  status: HealthStatus;
}

export interface DashboardOverview {
  period: ReportingPeriod;
  thresholds: Thresholds;
  cards: KpiCardData[];
  kpis: Kpis;
  previousKpis: Kpis | null;
  fullPeriodTarget: number;
  trend: TrendSeries;
  factories: FactoryPerformance[];
  statusCounts: Record<HealthStatus, number>;
}

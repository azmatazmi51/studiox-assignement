import type { Shift } from "@/lib/planning";
import type { AlertItem } from "./alert";
import type { FactoryRef } from "./auth";
import type { ProductPerformance, TrendSeries } from "./dashboard";
import type { HealthStatus, Kpis, MetricType, Thresholds } from "./metrics";
import type { ReportingPeriod } from "./reporting";
import type { DaySubmissions, SubmissionItem } from "./submission";

export interface FactoryDashboard {
  factory: FactoryRef;
  day: string;
  /** Null when no target is assigned for today. */
  today: DaySubmissions | null;
  /** Unfinished records of the last seven days, oldest first. */
  overdue: { day: string; items: SubmissionItem[] }[];
  period: ReportingPeriod;
  kpis: Kpis;
  fullPeriodTarget: number;
  metricStatus: Record<MetricType, HealthStatus>;
  thresholds: Thresholds;
  trend: TrendSeries;
  products: ProductPerformance[];
  alerts: AlertItem[];
}

/** Plan and defaults behind the entry forms for one day. */
export interface EntryPlan {
  day: string;
  today: string;
  firstDay: string;
  plan: DaySubmissions | null;
  activeMachines: number;
}

export interface ShiftSummary {
  shift: Shift;
  records: number;
  planned: number;
  actual: number;
  defective: number;
  achievement: number | null;
}

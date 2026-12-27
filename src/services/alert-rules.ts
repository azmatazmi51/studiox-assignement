/** Pure alert rules: decides which alerts a factory deserves. No database access. */
import { formatDay } from "@/lib/date-filters";
import { METRICS, classifyMetric } from "@/lib/metrics";
import { METRIC_TYPES, type AlertType, type Kpis, type MetricType, type Thresholds } from "@/types/metrics";
import type { AlertSeverity } from "@/types/alert";
import type { Day, ReportingPeriod } from "@/types/reporting";
import type { SubmissionItem } from "@/types/submission";

/** One day of data is too noisy to raise an alarm on. */
export const MIN_ELAPSED_DAYS = 2;
/** Fewer completed deliveries than this make the on-time rate meaningless. */
export const MIN_DELIVERED_ORDERS = 15;

export interface AlertCandidate {
  metricType: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  recommendation: string;
  metricValue: number;
  thresholdValue: number;
  targetQuantity: number | null;
  actualQuantity: number | null;
  shortfallQuantity: number | null;
  fullPeriodTarget: number | null;
}

export type RuleOutcome =
  | { metricType: AlertType; state: "breach"; candidate: AlertCandidate }
  | { metricType: AlertType; state: "healthy" }
  /** Too little data to raise or clear anything. */
  | { metricType: AlertType; state: "insufficient_data" };

const TITLES: Record<MetricType, string> = {
  PRODUCTION_ACHIEVEMENT: "Production Below Target",
  EQUIPMENT_UTILIZATION: "Low Equipment Utilization",
  ON_TIME_DELIVERY: "On-Time Delivery Below Target",
  FIRST_PASS_YIELD: "First-Pass Yield Below Target",
  INVENTORY_DAYS: "Excessive Inventory",
};

const RECOMMENDATIONS: Record<MetricType, string> = {
  PRODUCTION_ACHIEVEMENT:
    "Investigate equipment downtime, workforce availability, material shortages, and production bottlenecks.",
  EQUIPMENT_UTILIZATION:
    "Review the downtime log, changeover times and preventive maintenance schedule, and rebalance load across lines.",
  ON_TIME_DELIVERY:
    "Review late orders with logistics, re-prioritise overdue shipments, and check finished-goods availability against commitments.",
  FIRST_PASS_YIELD:
    "Audit process parameters and incoming material quality, and run root-cause analysis on the most frequent defects.",
  INVENTORY_DAYS:
    "Reduce production of slow-moving products, review reorder points, and work with sales to clear surplus stock.",
};

const number = new Intl.NumberFormat("en-IN");

const METRIC_VALUES: Record<MetricType, (kpis: Kpis) => number | null> = {
  PRODUCTION_ACHIEVEMENT: (kpis) => kpis.productionAchievement,
  EQUIPMENT_UTILIZATION: (kpis) => kpis.equipmentUtilization,
  ON_TIME_DELIVERY: (kpis) => kpis.onTimeDelivery,
  FIRST_PASS_YIELD: (kpis) => kpis.firstPassYield,
  INVENTORY_DAYS: (kpis) => kpis.inventoryDays,
};

function describe(
  metric: MetricType,
  factoryName: string,
  value: string,
  threshold: number,
  kpis: Kpis,
  period: ReportingPeriod,
): string {
  const through = formatDay(period.effectiveEnd);
  const scope = period.isPartial
    ? `for ${period.label}, through ${through} (${period.elapsedDays} of ${period.totalDays} days)`
    : `for ${period.label}`;
  switch (metric) {
    case "PRODUCTION_ACHIEVEMENT":
      return (
        `${factoryName} produced ${number.format(kpis.actualProduction)} of ` +
        `${number.format(kpis.productionTarget)} expected units (${value}%) ${scope}, ` +
        `a shortfall of ${number.format(kpis.productionShortfall)} units.`
      );
    case "EQUIPMENT_UTILIZATION":
      return `Equipment at ${factoryName} ran for ${value}% of available time ${scope}, below the ${threshold}% threshold.`;
    case "ON_TIME_DELIVERY":
      return (
        `${factoryName} delivered ${value}% of orders on time ${scope}, below the ${threshold}% threshold. ` +
        `${number.format(kpis.lateOrders)} of ${number.format(kpis.deliveredOrders)} orders were late.`
      );
    case "FIRST_PASS_YIELD":
      return `${value}% of units at ${factoryName} passed first inspection ${scope}, below the ${threshold}% threshold.`;
    case "INVENTORY_DAYS":
      return `${factoryName} is holding ${value} days of inventory ${scope}, above the ${threshold}-day threshold.`;
  }
}

export function evaluateFactory(input: {
  factoryName: string;
  /** KPIs measured over the elapsed days, against the target prorated to those days. */
  kpis: Kpis;
  fullPeriodTarget: number;
  period: ReportingPeriod;
  thresholds: Thresholds;
}): RuleOutcome[] {
  const { factoryName, kpis, fullPeriodTarget, period, thresholds } = input;

  return METRIC_TYPES.map((metricType): RuleOutcome => {
    const value = METRIC_VALUES[metricType](kpis);
    const threshold = thresholds[metricType];
    const status = classifyMetric(metricType, value, threshold);
    // The company may be further ahead than this factory, whose first day is still one day.
    const tooFewDays =
      metricType === "PRODUCTION_ACHIEVEMENT" &&
      kpis.reportedDays < Math.min(MIN_ELAPSED_DAYS, period.totalDays);
    const tooFewOrders = metricType === "ON_TIME_DELIVERY" && kpis.deliveredOrders < MIN_DELIVERED_ORDERS;

    if (
      value === null ||
      status === "no_data" ||
      period.elapsedDays < Math.min(MIN_ELAPSED_DAYS, period.totalDays) ||
      tooFewDays ||
      tooFewOrders
    ) {
      return { metricType, state: "insufficient_data" };
    }
    if (status === "healthy") return { metricType, state: "healthy" };

    const metricValue = Math.round(value * 100) / 100;
    const thresholdValue = status === "critical" ? threshold.critical : threshold.warning;
    const isProduction = metricType === "PRODUCTION_ACHIEVEMENT";
    const display = METRICS[metricType].unit === "days" ? value.toFixed(1) : value.toFixed(2);
    return {
      metricType,
      state: "breach",
      candidate: {
        metricType,
        severity: status === "critical" ? "CRITICAL" : "WARNING",
        title: TITLES[metricType],
        description: describe(metricType, factoryName, display, thresholdValue, kpis, period),
        recommendation: RECOMMENDATIONS[metricType],
        metricValue,
        thresholdValue,
        targetQuantity: isProduction ? kpis.productionTarget : null,
        actualQuantity: isProduction ? kpis.actualProduction : null,
        shortfallQuantity: isProduction ? kpis.productionShortfall : null,
        fullPeriodTarget: isProduction ? fullPeriodTarget : null,
      },
    };
  });
}

/** Judges one finished day: were all expected records submitted? */
export function evaluateSubmissions(factoryName: string, day: Day, items: SubmissionItem[]): RuleOutcome {
  const metricType = "MISSING_SUBMISSION" as const;
  const missing = items.filter((item) => !item.done);
  if (missing.length === 0) return { metricType, state: "healthy" };
  const production = items.filter((item) => item.domain === "production");
  const noProduction = production.length > 0 && production.every((item) => !item.done && !item.started);
  return {
    metricType,
    state: "breach",
    candidate: {
      metricType,
      severity: noProduction ? "CRITICAL" : "WARNING",
      title: "Missing Daily Submissions",
      description:
        `${factoryName} has not completed ${missing.length} of ${items.length} required records for ` +
        `${formatDay(day)}: ${missing.map((item) => item.label).join("; ")}. ` +
        "The missing data is left out of the performance figures.",
      recommendation:
        "Ask the factory to submit the missing records, or confirm that the line was not running.",
      metricValue: items.length - missing.length,
      thresholdValue: items.length,
      targetQuantity: null,
      actualQuantity: null,
      shortfallQuantity: null,
      fullPeriodTarget: null,
    },
  };
}

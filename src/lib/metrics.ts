import type { AlertType, HealthStatus, MetricType, MetricThreshold, Thresholds } from "@/types/metrics";

export interface MetricDefinition {
  label: string;
  shortLabel: string;
  unit: "percent" | "days";
  /** Whether a bigger number is better. Inventory days is the exception. */
  higherIsBetter: boolean;
}

export const METRICS: Record<MetricType, MetricDefinition> = {
  PRODUCTION_ACHIEVEMENT: {
    label: "Production achievement",
    shortLabel: "Production",
    unit: "percent",
    higherIsBetter: true,
  },
  EQUIPMENT_UTILIZATION: {
    label: "Equipment utilization",
    shortLabel: "Equipment",
    unit: "percent",
    higherIsBetter: true,
  },
  ON_TIME_DELIVERY: {
    label: "On-time delivery",
    shortLabel: "Delivery",
    unit: "percent",
    higherIsBetter: true,
  },
  FIRST_PASS_YIELD: {
    label: "First-pass yield",
    shortLabel: "Quality",
    unit: "percent",
    higherIsBetter: true,
  },
  INVENTORY_DAYS: {
    label: "Inventory days",
    shortLabel: "Inventory",
    unit: "days",
    higherIsBetter: false,
  },
};

export const ALERT_INFO: Record<
  AlertType,
  { label: string; shortLabel: string; unit: "percent" | "days" | "records" }
> = {
  ...METRICS,
  MISSING_SUBMISSION: { label: "Missing submissions", shortLabel: "Missing data", unit: "records" },
};

/** Used to seed the database, and as a fallback if a threshold row is missing. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  PRODUCTION_ACHIEVEMENT: { target: 100, warning: 95, critical: 80 },
  EQUIPMENT_UTILIZATION: { target: 85, warning: 75, critical: 65 },
  ON_TIME_DELIVERY: { target: 95, warning: 90, critical: 80 },
  FIRST_PASS_YIELD: { target: 97, warning: 95, critical: 92 },
  INVENTORY_DAYS: { target: 20, warning: 30, critical: 45 },
};

/**
 * Classifies a value against its thresholds.
 * Compared at two decimals, the precision alerts are stored and displayed with.
 */
export function classifyMetric(
  metric: MetricType,
  value: number | null,
  threshold: MetricThreshold,
): HealthStatus {
  if (value === null || !Number.isFinite(value)) return "no_data";
  const rounded = Math.round(value * 100) / 100;
  if (METRICS[metric].higherIsBetter) {
    if (rounded >= threshold.warning) return "healthy";
    return rounded >= threshold.critical ? "warning" : "critical";
  }
  if (rounded <= threshold.warning) return "healthy";
  return rounded <= threshold.critical ? "warning" : "critical";
}

export const METRIC_TYPES = [
  "PRODUCTION_ACHIEVEMENT",
  "EQUIPMENT_UTILIZATION",
  "ON_TIME_DELIVERY",
  "FIRST_PASS_YIELD",
  "INVENTORY_DAYS",
] as const;
export type MetricType = (typeof METRIC_TYPES)[number];

/** What an alert can be about: a metric beyond its limit, or data that never arrived. */
export const ALERT_TYPES = [...METRIC_TYPES, "MISSING_SUBMISSION"] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export type HealthStatus = "healthy" | "warning" | "critical" | "no_data";

export interface MetricThreshold {
  target: number;
  /** Healthy up to and including this value. */
  warning: number;
  /** Critical beyond this value. */
  critical: number;
}
export type Thresholds = Record<MetricType, MetricThreshold>;

/** Additive building blocks of every KPI. Ratios are only taken after summing these. */
export interface MetricSums {
  /** Target of the shifts that were reported. Missing reports are not counted as lost output. */
  targetQuantity: number;
  /** Target of every shift in the range, reported or not. */
  scheduledQuantity: number;
  /** Days with at least one production record. */
  reportedDays: number;
  plannedQuantity: number;
  actualQuantity: number;
  defectiveQuantity: number;
  reworkedQuantity: number;
  availableMinutes: number;
  operatingMinutes: number;
  downtimeMinutes: number;
  idealMinutes: number;
  equipmentUnits: number;
  goodUnits: number;
  deliveredOrders: number;
  onTimeOrders: number;
  inspectedUnits: number;
  firstPassUnits: number;
  /** Sum of daily closing inventory values. */
  inventoryValueSum: number;
  /** Number of distinct days with an inventory snapshot. */
  inventoryDayCount: number;
  costOfGoodsSold: number;
}

/** Derived KPIs. `null` means "not computable": no data or a zero denominator. */
export interface Kpis {
  /** Target of the reported shifts. */
  productionTarget: number;
  /** Share of the scheduled target that has been reported on, in percent. */
  reportingCoverage: number | null;
  reportedDays: number;
  plannedProduction: number;
  actualProduction: number;
  productionAchievement: number | null;
  productionShortfall: number;
  equipmentUtilization: number | null;
  availability: number | null;
  performance: number | null;
  quality: number | null;
  oee: number | null;
  downtimeHours: number;
  onTimeDelivery: number | null;
  deliveredOrders: number;
  lateOrders: number;
  firstPassYield: number | null;
  inspectedUnits: number;
  defectiveUnits: number;
  reworkedUnits: number;
  defectRate: number | null;
  inventoryDays: number | null;
  averageInventoryValue: number | null;
  costOfGoodsSold: number;
}

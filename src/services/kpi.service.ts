/**
 * Pure KPI formulas. This is the only place ratios are computed; the frontend and the
 * alert engine both consume the result.
 *
 * Company-wide figures come from summing the raw quantities of every factory first
 * (`combineFactories`) and dividing once, so large plants weigh more than small ones.
 */
import type { Kpis, MetricSums } from "@/types/metrics";

export const EMPTY_SUMS: Readonly<MetricSums> = {
  targetQuantity: 0,
  scheduledQuantity: 0,
  reportedDays: 0,
  plannedQuantity: 0,
  actualQuantity: 0,
  defectiveQuantity: 0,
  reworkedQuantity: 0,
  availableMinutes: 0,
  operatingMinutes: 0,
  downtimeMinutes: 0,
  idealMinutes: 0,
  equipmentUnits: 0,
  goodUnits: 0,
  deliveredOrders: 0,
  onTimeOrders: 0,
  inspectedUnits: 0,
  firstPassUnits: 0,
  inventoryValueSum: 0,
  inventoryDayCount: 0,
  costOfGoodsSold: 0,
};

/** Division that reports "not computable" instead of NaN or Infinity. */
export function ratio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return numerator / denominator;
}

export function percentage(numerator: number, denominator: number): number | null {
  const value = ratio(numerator, denominator);
  return value === null ? null : value * 100;
}

export const productionAchievement = (actual: number, target: number) => percentage(actual, target);

/** Units missing against the target; never negative. */
export const productionShortfall = (actual: number, target: number) =>
  Math.max(0, Math.round(target - actual));

export const equipmentUtilization = (operating: number, available: number) =>
  percentage(operating, available);

export const onTimeDelivery = (onTime: number, delivered: number) => percentage(onTime, delivered);

export const firstPassYield = (firstPass: number, inspected: number) => percentage(firstPass, inspected);

export interface OeeInput {
  availableMinutes: number;
  operatingMinutes: number;
  /** Ideal cycle time × total units. */
  idealMinutes: number;
  totalUnits: number;
  goodUnits: number;
}

export function oee(input: OeeInput) {
  const availability = percentage(input.operatingMinutes, input.availableMinutes);
  const performance = percentage(input.idealMinutes, input.operatingMinutes);
  const quality = percentage(input.goodUnits, input.totalUnits);
  return {
    availability,
    performance,
    quality,
    oee:
      availability === null || performance === null || quality === null
        ? null
        : (availability * performance * quality) / 10_000,
  };
}

/** (Average inventory value / cost of goods sold) × days. */
export function inventoryDays(averageValue: number, cogs: number, days: number): number | null {
  const turns = ratio(averageValue, cogs);
  return turns === null || days <= 0 ? null : turns * days;
}

/** Adds up factories that cover the same days. */
export function combineFactories(sums: readonly MetricSums[]): MetricSums {
  const total: MetricSums = { ...EMPTY_SUMS };
  for (const item of sums) {
    for (const key of Object.keys(total) as (keyof MetricSums)[]) {
      // Same calendar days in every factory, so days are not additive.
      const isDays = key === "inventoryDayCount" || key === "reportedDays";
      total[key] = isDays ? Math.max(total[key], item[key]) : total[key] + item[key];
    }
  }
  return total;
}

export function calculateKpis(sums: MetricSums): Kpis {
  const effectiveness = oee({
    availableMinutes: sums.availableMinutes,
    operatingMinutes: sums.operatingMinutes,
    idealMinutes: sums.idealMinutes,
    totalUnits: sums.equipmentUnits,
    goodUnits: sums.goodUnits,
  });
  const averageInventoryValue = ratio(sums.inventoryValueSum, sums.inventoryDayCount);

  return {
    productionTarget: Math.round(sums.targetQuantity),
    reportingCoverage: percentage(sums.targetQuantity, sums.scheduledQuantity),
    reportedDays: sums.reportedDays,
    plannedProduction: sums.plannedQuantity,
    actualProduction: sums.actualQuantity,
    productionAchievement: productionAchievement(sums.actualQuantity, sums.targetQuantity),
    productionShortfall: productionShortfall(sums.actualQuantity, sums.targetQuantity),
    equipmentUtilization: equipmentUtilization(sums.operatingMinutes, sums.availableMinutes),
    ...effectiveness,
    downtimeHours: sums.downtimeMinutes / 60,
    onTimeDelivery: onTimeDelivery(sums.onTimeOrders, sums.deliveredOrders),
    deliveredOrders: sums.deliveredOrders,
    lateOrders: sums.deliveredOrders - sums.onTimeOrders,
    firstPassYield: firstPassYield(sums.firstPassUnits, sums.inspectedUnits),
    inspectedUnits: sums.inspectedUnits,
    defectiveUnits: sums.defectiveQuantity,
    reworkedUnits: sums.reworkedQuantity,
    defectRate: percentage(sums.defectiveQuantity, sums.actualQuantity),
    inventoryDays: inventoryDays(averageInventoryValue ?? 0, sums.costOfGoodsSold, sums.inventoryDayCount),
    averageInventoryValue,
    costOfGoodsSold: sums.costOfGoodsSold,
  };
}

/** Change between two periods: absolute difference and relative change in percent. */
export function compare(current: number | null, previous: number | null) {
  if (current === null || previous === null) return { difference: null, changePercent: null };
  return {
    difference: current - previous,
    changePercent: previous === 0 ? null : ((current - previous) / previous) * 100,
  };
}

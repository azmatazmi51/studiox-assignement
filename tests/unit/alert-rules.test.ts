import { describe, expect, it } from "vitest";
import { resolveReportingPeriod } from "@/lib/date-filters";
import { DEFAULT_THRESHOLDS, classifyMetric } from "@/lib/metrics";
import { evaluateFactory } from "@/services/alert-rules";
import { EMPTY_SUMS, calculateKpis } from "@/services/kpi.service";
import type { MetricSums } from "@/types/metrics";
import { thresholdsSchema } from "@/lib/validations/settings";

const healthy: MetricSums = {
  ...EMPTY_SUMS,
  targetQuantity: 12000,
  scheduledQuantity: 12000,
  reportedDays: 30,
  actualQuantity: 12000,
  availableMinutes: 1000,
  operatingMinutes: 880,
  deliveredOrders: 100,
  onTimeOrders: 97,
  inspectedUnits: 1000,
  firstPassUnits: 980,
  inventoryValueSum: 30 * 600,
  inventoryDayCount: 30,
  costOfGoodsSold: 1000,
};
const november = resolveReportingPeriod({ period: "monthly", startDate: "2026-11-01" }, "2026-12-15");

const breaches = (sums: Partial<MetricSums>, period = november) =>
  evaluateFactory({
    factoryName: "Noida Manufacturing Plant",
    kpis: calculateKpis({ ...healthy, ...sums }),
    fullPeriodTarget: 12000,
    period,
    thresholds: DEFAULT_THRESHOLDS,
  }).flatMap((outcome) => (outcome.state === "breach" ? [outcome.candidate] : []));

describe("severity", () => {
  const production = (value: number | null) =>
    classifyMetric("PRODUCTION_ACHIEVEMENT", value, DEFAULT_THRESHOLDS.PRODUCTION_ACHIEVEMENT);

  it("follows the achievement bands, boundaries included", () => {
    expect(production(95)).toBe("healthy");
    expect(production(94.99)).toBe("warning");
    expect(production(80)).toBe("warning");
    expect(production(79.99)).toBe("critical");
    expect(production(null)).toBe("no_data");
  });
  it("is inverted for inventory days, where less is better", () => {
    const inventory = (value: number) =>
      classifyMetric("INVENTORY_DAYS", value, DEFAULT_THRESHOLDS.INVENTORY_DAYS);
    expect(inventory(30)).toBe("healthy");
    expect(inventory(31)).toBe("warning");
    expect(inventory(46)).toBe("critical");
  });
});

describe("alert rules", () => {
  it("raise nothing for a healthy factory", () => expect(breaches({})).toEqual([]));

  it("do not judge production that was hardly reported", () => {
    expect(breaches({ reportedDays: 1, targetQuantity: 400, actualQuantity: 200 })).toEqual([]);
  });

  it("describe the production shortfall", () => {
    const [alert] = breaches({ actualQuantity: 8000 });
    expect(alert).toMatchObject({
      title: "Production Below Target",
      severity: "CRITICAL",
      metricValue: 66.67,
      targetQuantity: 12000,
      actualQuantity: 8000,
      shortfallQuantity: 4000,
    });
    expect(alert.description).toContain("8,000 of 12,000");
    expect(alert.recommendation).toContain("equipment downtime");
  });

  it.each([
    ["EQUIPMENT_UTILIZATION", { operatingMinutes: 749 }],
    ["ON_TIME_DELIVERY", { onTimeOrders: 89 }],
    ["FIRST_PASS_YIELD", { firstPassUnits: 949 }],
    ["INVENTORY_DAYS", { inventoryValueSum: 30 * 1100 }],
  ] as const)("raise a warning for %s just beyond its limit", (metricType, sums) => {
    const alerts = breaches(sums);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ metricType, severity: "WARNING" });
  });

  it("stay silent on a single day of data", () => {
    const firstDay = resolveReportingPeriod({ period: "monthly" }, "2026-12-01");
    expect(breaches({ actualQuantity: 1 }, firstDay)).toEqual([]);
  });
  it("ignore the on-time rate of a handful of orders", () => {
    expect(breaches({ deliveredOrders: 4, onTimeOrders: 1 })).toEqual([]);
  });
});

describe("threshold settings", () => {
  it("accept the defaults", () => expect(thresholdsSchema.safeParse(DEFAULT_THRESHOLDS).success).toBe(true));
  it("reject limits in the wrong order", () => {
    const swapped = { ...DEFAULT_THRESHOLDS, ON_TIME_DELIVERY: { target: 95, warning: 70, critical: 80 } };
    expect(thresholdsSchema.safeParse(swapped).success).toBe(false);
  });
});

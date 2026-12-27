import { describe, expect, it } from "vitest";
import {
  EMPTY_SUMS,
  calculateKpis,
  combineFactories,
  compare,
  equipmentUtilization,
  firstPassYield,
  inventoryDays,
  oee,
  onTimeDelivery,
  productionAchievement,
  productionShortfall,
} from "@/services/kpi.service";

describe("production achievement", () => {
  it("is actual over target in percent", () => {
    expect(productionAchievement(8000, 12000)).toBeCloseTo(66.67, 2);
  });
  it("can exceed 100%", () => expect(productionAchievement(110, 100)).toBeCloseTo(110));
  it("is not computable without a target", () => {
    expect(productionAchievement(100, 0)).toBeNull();
    expect(productionAchievement(0, 0)).toBeNull();
  });
});

describe("production shortfall", () => {
  it("is the number of missing units", () => expect(productionShortfall(8000, 12000)).toBe(4000));
  it("is zero when the target is met or beaten", () => {
    expect(productionShortfall(12000, 12000)).toBe(0);
    expect(productionShortfall(13000, 12000)).toBe(0);
  });
});

describe("equipment utilization", () => {
  it("is operating over available time", () => expect(equipmentUtilization(1080, 1440)).toBe(75));
  it("is null without available time", () => expect(equipmentUtilization(0, 0)).toBeNull());
});

describe("OEE", () => {
  it("multiplies availability, performance and quality", () => {
    const result = oee({
      availableMinutes: 480,
      operatingMinutes: 420,
      idealMinutes: 378, // ideal cycle time × units
      totalUnits: 1000,
      goodUnits: 950,
    });
    expect(result.availability).toBeCloseTo(87.5);
    expect(result.performance).toBeCloseTo(90);
    expect(result.quality).toBeCloseTo(95);
    expect(result.oee).toBeCloseTo(0.875 * 0.9 * 0.95 * 100);
  });
  it("is null when any factor is not computable", () => {
    const result = oee({
      availableMinutes: 480,
      operatingMinutes: 0,
      idealMinutes: 0,
      totalUnits: 0,
      goodUnits: 0,
    });
    expect(result.availability).toBe(0);
    expect(result.performance).toBeNull();
    expect(result.oee).toBeNull();
  });
});

describe("on-time delivery and first-pass yield", () => {
  it("compute rates", () => {
    expect(onTimeDelivery(45, 50)).toBe(90);
    expect(firstPassYield(970, 1000)).toBe(97);
  });
  it("are null without deliveries or inspections", () => {
    expect(onTimeDelivery(0, 0)).toBeNull();
    expect(firstPassYield(0, 0)).toBeNull();
  });
});

describe("inventory days", () => {
  it("is average value over cost of goods sold, times days", () => {
    expect(inventoryDays(500, 1500, 30)).toBeCloseTo(10);
  });
  it("is null when nothing was sold", () => expect(inventoryDays(500, 0, 30)).toBeNull());
});

describe("company-wide KPIs", () => {
  const large = {
    ...EMPTY_SUMS,
    targetQuantity: 9000,
    actualQuantity: 9000,
    inventoryValueSum: 300,
    inventoryDayCount: 3,
    costOfGoodsSold: 50,
  };
  const small = {
    ...EMPTY_SUMS,
    targetQuantity: 1000,
    actualQuantity: 500,
    inventoryValueSum: 150,
    inventoryDayCount: 3,
    costOfGoodsSold: 25,
  };

  it("weight factories by volume instead of averaging percentages", () => {
    const kpis = calculateKpis(combineFactories([large, small]));
    expect(kpis.productionAchievement).toBeCloseTo(95); // the naive average would be 75
  });
  it("do not multiply days by the number of factories", () => {
    const kpis = calculateKpis(combineFactories([large, small]));
    expect(kpis.averageInventoryValue).toBeCloseTo(150);
    expect(kpis.inventoryDays).toBeCloseTo((150 / 75) * 3);
  });
  it("report null, never NaN, without data", () => {
    const kpis = calculateKpis(combineFactories([]));
    expect(kpis.productionAchievement).toBeNull();
    expect(kpis.oee).toBeNull();
    expect(kpis.inventoryDays).toBeNull();
    expect(Object.values(kpis).some((value) => Number.isNaN(value))).toBe(false);
  });
});

describe("period comparison", () => {
  it("returns the difference and the relative change", () => {
    expect(compare(110, 100)).toEqual({ difference: 10, changePercent: 10 });
  });
  it("handles missing and zero baselines", () => {
    expect(compare(110, null)).toEqual({ difference: null, changePercent: null });
    expect(compare(5, 0)).toEqual({ difference: 5, changePercent: null });
  });
});

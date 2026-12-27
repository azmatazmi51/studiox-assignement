import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getOverview } from "@/app/api/dashboard/overview/route";
import { GET as getTrends } from "@/app/api/dashboard/production-trends/route";
import { GET as getRecords } from "@/app/api/production/records/route";
import { prisma } from "@/lib/prisma";
import { countDays, dayToDb, dbToDay, overlapDays } from "@/lib/date-filters";
import { getDashboardOverview, getProductionTrend } from "@/services/dashboard.service";
import { getFactoryDetail } from "@/services/factory.service";
import { getDataWindow } from "@/services/period.service";
import { request as buildRequest, signInAs, type Actor } from "./helpers";
import type { PeriodQuery } from "@/types/reporting";

let actor: Actor;
const request = (path: string) => buildRequest(path, actor);
let dataThrough: string;

beforeAll(async () => {
  actor = await signInAs("ops.head");
  ({ dataThrough } = await getDataWindow());
});
afterAll(() => prisma.$disconnect());

async function actualInDatabase(start: string, end: string, factoryId?: string) {
  const { _sum } = await prisma.productionRecord.aggregate({
    where: { factoryId, productionDate: { gte: dayToDb(start), lte: dayToDb(end) } },
    _sum: { actualQuantity: true },
  });
  return _sum.actualQuantity ?? 0;
}

describe("dashboard figures", () => {
  it("covers all 11 factories", async () => {
    const { factories } = await getDashboardOverview({ period: "monthly" });
    expect(factories).toHaveLength(11);
    expect(factories.every((factory) => factory.kpis.actualProduction > 0)).toBe(true);
  });

  it.each<PeriodQuery>([
    { period: "weekly" },
    { period: "monthly" },
    { period: "quarterly" },
    { period: "yearly" },
    { period: "custom", startDate: "2026-02-10", endDate: "2026-04-03" },
  ])("matches the stored records for a $period period", async (query) => {
    const { period, kpis, trend, factories } = await getDashboardOverview(query);
    const stored = await actualInDatabase(period.start, period.effectiveEnd);
    expect(kpis.actualProduction).toBe(stored);
    // Buckets and factories are two other ways of slicing the same total.
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(sum(trend.points.map((point) => point.kpis.actualProduction))).toBe(stored);
    expect(sum(factories.map((factory) => factory.kpis.actualProduction))).toBe(stored);
  });

  it("returns different KPIs for different periods", async () => {
    const [week, month, year] = await Promise.all(
      (["weekly", "monthly", "yearly"] as const).map((period) => getDashboardOverview({ period })),
    );
    expect(week.kpis.actualProduction).toBeLessThan(month.kpis.actualProduction);
    expect(month.kpis.actualProduction).toBeLessThan(year.kpis.actualProduction);
    expect(new Set([week, month, year].map((item) => item.kpis.onTimeDelivery)).size).toBe(3);
  });

  it("prorates the target to the elapsed days", async () => {
    const { period, kpis } = await getDashboardOverview({
      period: "custom",
      startDate: `${dataThrough.slice(0, 7)}-01`,
      endDate: dataThrough,
    });
    const elapsed = { start: period.start, end: period.effectiveEnd };
    const targets = await prisma.productionTarget.findMany({
      where: {
        targetPeriod: "MONTHLY",
        startDate: { lte: dayToDb(elapsed.end) },
        endDate: { gte: dayToDb(elapsed.start) },
      },
    });
    const expected = targets.reduce((sum, target) => {
      const range = { start: dbToDay(target.startDate), end: dbToDay(target.endDate) };
      return sum + (target.targetQuantity * overlapDays(range, elapsed)) / countDays(range);
    }, 0);
    expect(kpis.productionTarget).toBe(Math.round(expected));
  });

  it("shows the same factory figures in the comparison and on the detail page", async () => {
    const query: PeriodQuery = { period: "monthly", startDate: "2026-11-01" };
    const [{ factories }, detail] = await Promise.all([
      getDashboardOverview(query),
      getFactoryDetail("FAC-02", query),
    ]);
    const listed = factories.find((factory) => factory.code === "FAC-02")!;
    expect(detail.factory.kpis).toEqual(listed.kpis);
    expect(detail.products.reduce((sum, product) => sum + product.kpis.actualProduction, 0)).toBe(
      await actualInDatabase("2026-11-01", "2026-11-30", detail.factory.id),
    );
  });

  it("omits the comparison when the earlier period has no data", async () => {
    const { coverage } = await getDataWindow();
    const { previousKpis } = await getDashboardOverview({ period: "monthly", startDate: coverage!.start });
    expect(previousKpis).toBeNull();
  });

  it("aggregates the trend by the requested unit", async () => {
    const query: PeriodQuery = { period: "monthly", startDate: "2026-11-01" };
    expect((await getProductionTrend(query, {}, "daily")).points).toHaveLength(30);
    expect((await getProductionTrend(query)).granularity).toBe("weekly");
  });
});

describe("API validation", () => {
  it.each([
    ["reversed dates", "period=custom&startDate=2026-05-02&endDate=2026-05-01"],
    ["a missing end date", "period=custom&startDate=2026-05-02"],
    ["an impossible date", "period=monthly&startDate=2026-02-30"],
    ["an unknown period", "period=hourly"],
    ["an oversized range", "period=custom&startDate=2000-01-01&endDate=2026-01-01"],
  ])("rejects %s with 400", async (_name, query) => {
    const response = await getOverview(request(`dashboard/overview?${query}`), undefined);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR" } });
  });
  it("answers 404 for an unknown factory", async () => {
    const response = await getTrends(request("dashboard/production-trends?factoryId=FAC-99"), undefined);
    expect(response.status).toBe(404);
  });
  it("filters records by factory code and product SKU", async () => {
    const read = async (query: string) => {
      const response = await getRecords(request(`production/records?${query}`), undefined);
      return (await response.json()).data as { total: number; items: { factoryCode: string }[] };
    };
    const [all, factory, product] = await Promise.all([
      read(""),
      read("factoryId=FAC-02"),
      read("factoryId=FAC-02&productId=NX-CTL-150"),
    ]);
    expect(factory.total).toBeGreaterThan(0);
    expect(factory.total).toBeLessThan(all.total);
    expect(factory.items.every((item) => item.factoryCode === "FAC-02")).toBe(true);
    expect(product.total).toBeGreaterThan(0);
    expect(product.total).toBeLessThan(factory.total);
  });
  it("paginates records without overlap", async () => {
    const page = async (number: number) => {
      const response = await getRecords(request(`production/records?page=${number}&pageSize=25`), undefined);
      const { data } = await response.json();
      return data.items.map((item: { id: string }) => item.id) as string[];
    };
    const [first, second] = await Promise.all([page(1), page(2)]);
    expect(new Set([...first, ...second]).size).toBe(50);
  });
});

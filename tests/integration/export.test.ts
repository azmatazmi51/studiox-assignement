import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { GET } from "@/app/api/export/route";
import { prisma } from "@/lib/prisma";
import { EXPORT_REPORTS } from "@/types/export";
import { request as buildRequest, signInAs, type Actor } from "./helpers";
import { getDashboardOverview } from "@/services/dashboard.service";

const NOVEMBER = "period=monthly&startDate=2026-11-01";
let actor: Actor;
const request = (query: string) => GET(buildRequest(`export?${query}`, actor), undefined);

beforeAll(async () => {
  actor = await signInAs("ops.head");
});

async function open(query: string) {
  const response = await request(query);
  expect(response.status).toBe(200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  return { workbook, fileName: response.headers.get("Content-Disposition") };
}

/** Reads a table sheet into objects keyed by column header. */
function table(workbook: ExcelJS.Workbook, name: string) {
  const sheet = workbook.getWorksheet(name)!;
  const headers = (sheet.getRow(1).values as string[]).slice(1);
  return Array.from({ length: sheet.rowCount - 1 }, (_, index) =>
    Object.fromEntries(headers.map((header, column) => [header, sheet.getCell(index + 2, column + 1).value])),
  );
}

afterAll(() => prisma.$disconnect());

describe("Excel export", () => {
  it("matches the dashboard", async () => {
    const [{ workbook }, overview] = await Promise.all([
      open(`report=overview&${NOVEMBER}`),
      getDashboardOverview({ period: "monthly", startDate: "2026-11-01" }),
    ]);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Summary",
      "Factories",
      "Trend",
      "Products",
      "Alerts",
    ]);
    const factories = table(workbook, "Factories");
    expect(factories).toHaveLength(11);
    for (const factory of overview.factories) {
      const row = factories.find((item) => item.Code === factory.code)!;
      expect(row.Actual).toBe(factory.kpis.actualProduction);
      expect(row.Target).toBe(factory.kpis.productionTarget);
      expect(row.Achievement).toBeCloseTo(factory.kpis.productionAchievement! / 100, 10);
    }
    const total = (sheet: string) => table(workbook, sheet).reduce((sum, row) => sum + Number(row.Actual), 0);
    expect(total("Trend")).toBe(overview.kpis.actualProduction);
    expect(total("Products")).toBe(overview.kpis.actualProduction);
  });

  it("stores dates as real dates on the right day", async () => {
    const { workbook } = await open(`report=overview&${NOVEMBER}`);
    expect(table(workbook, "Trend")[0].From).toEqual(new Date("2026-11-01T00:00:00Z"));
  });

  it("stores alert values as numbers in their own unit", async () => {
    const { workbook } = await open(`report=overview&${NOVEMBER}`);
    const alerts = table(workbook, "Alerts");
    expect(alerts.length).toBeGreaterThan(0);
    for (const alert of alerts) expect(typeof alert.Value).toBe("number");
    const sheet = workbook.getWorksheet("Alerts")!;
    const formats = alerts.map((alert, index) => [alert.Alert, sheet.getCell(index + 2, 5).numFmt]);
    expect(formats).toContainEqual(["Excessive Inventory", '#,##0.0" days"']);
    expect(formats).toContainEqual(["Production Below Target", "0.00%"]);
  });

  it("applies the factory and product filters", async () => {
    const { workbook, fileName } = await open(
      `report=production&${NOVEMBER}&factoryId=FAC-02&productId=NX-CTL-150`,
    );
    expect(table(workbook, "Factories").map((row) => row.Code)).toEqual(["FAC-02"]);
    expect(table(workbook, "Products").map((row) => row.SKU)).toEqual(["NX-CTL-150"]);
    expect(fileName).toContain("nexora-production-analytics-fac-02-nx-ctl-150-2026-11-01-to-2026-11-30.xlsx");
  });

  it.each(EXPORT_REPORTS)("builds the %s report", async (report) => {
    const { workbook } = await open(`report=${report}&period=quarterly`);
    expect(table(workbook, "Factories")).toHaveLength(11);
    expect(workbook.getWorksheet("Products") !== undefined).toBe(
      !["equipment", "deliveries"].includes(report),
    );
  });

  it("returns the usual JSON errors", async () => {
    expect((await request("report=unknown")).status).toBe(400);
    expect((await request("report=overview&period=custom")).status).toBe(400);
    expect((await request("report=overview&factoryId=FAC-99")).status).toBe(404);
  });
});

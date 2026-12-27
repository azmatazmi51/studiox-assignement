/**
 * Excel reports. Figures come from the same services as the dashboard, so a workbook always
 * matches the screen it was exported from.
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, formatDay, formatRange, todayInTimezone } from "@/lib/date-filters";
import { formatTimestamp } from "@/lib/format";
import { ALERT_INFO } from "@/lib/metrics";
import {
  FONT,
  FORMAT,
  addTableSheet,
  dateCell,
  percentCell,
  writeTable,
  type CellValue,
  type SheetColumn,
} from "@/lib/workbook";
import type { AlertItem } from "@/types/alert";
import type { FactoryPerformance, KpiCardData, ProductPerformance, TrendPoint } from "@/types/dashboard";
import type { ExportReport } from "@/types/export";
import type { HealthStatus, Kpis, MetricType } from "@/types/metrics";
import type { PeriodQuery } from "@/types/reporting";
import { listAlerts } from "./alert.service";
import { getDashboardOverview } from "./dashboard.service";
import { getDeliveryBacklog, getOperationsReport } from "./operations.service";
import { getProductPerformance, resolveFilter, type DimensionFilter } from "./performance.service";

const TITLES: Record<ExportReport, string> = {
  overview: "Executive Overview",
  production: "Production Analytics",
  equipment: "Equipment & OEE",
  deliveries: "Delivery Performance",
  quality: "Quality Management",
  inventory: "Inventory Management",
};

/** An area report lists only the alerts about its own metric. */
const ALERT_METRIC: Partial<Record<ExportReport, MetricType>> = {
  production: "PRODUCTION_ACHIEVEMENT",
  equipment: "EQUIPMENT_UTILIZATION",
  deliveries: "ON_TIME_DELIVERY",
  quality: "FIRST_PASS_YIELD",
  inventory: "INVENTORY_DAYS",
};

const ALL_ALERTS = { page: 1, pageSize: 10_000 };

const STATUS_LABEL: Record<HealthStatus, string> = {
  healthy: "Healthy",
  warning: "Warning",
  critical: "Critical",
  no_data: "No data",
};

const TREND_HEADER = { daily: "Day", weekly: "Week", monthly: "Month", yearly: "Year" } as const;

/** Machine time and orders are not recorded per product. */
const hasProducts = (report: ExportReport) => report !== "equipment" && report !== "deliveries";

// ── Column definitions ──────────────────────────────────────────────────────

type WithKpis = { kpis: Kpis };

const units = <T extends WithKpis>(header: string, key: keyof Kpis): SheetColumn<T> => ({
  header,
  width: 14,
  format: FORMAT.integer,
  value: ({ kpis }) => kpis[key],
});
const percent = <T extends WithKpis>(
  header: string,
  key: keyof Kpis,
  status?: (row: T) => HealthStatus,
): SheetColumn<T> => ({
  header,
  width: 14,
  format: FORMAT.percent,
  value: ({ kpis }) => percentCell(kpis[key]),
  status,
});
const days = <T extends WithKpis>(status?: (row: T) => HealthStatus): SheetColumn<T> => ({
  header: "Inventory days",
  width: 14,
  format: FORMAT.decimal,
  value: ({ kpis }) => kpis.inventoryDays,
  status,
});
const currency = <T extends WithKpis>(header: string, key: keyof Kpis): SheetColumn<T> => ({
  header,
  width: 20,
  format: FORMAT.currency,
  value: ({ kpis }) => kpis[key],
});

const byMetric = (metric: MetricType) => (factory: FactoryPerformance) => factory.metricStatus[metric];

function factoryColumns(isPartial: boolean): SheetColumn<FactoryPerformance>[] {
  return [
    { header: "Factory", width: 32, value: (row) => row.name },
    { header: "Code", width: 10, value: (row) => row.code },
    { header: "Location", width: 26, value: (row) => row.location },
    { header: "Manager", width: 22, value: (row) => row.managerName },
    units(isPartial ? "Target to date" : "Target", "productionTarget"),
    units("Actual", "actualProduction"),
    units("Shortfall", "productionShortfall"),
    percent("Achievement", "productionAchievement", byMetric("PRODUCTION_ACHIEVEMENT")),
    percent("Data reported", "reportingCoverage"),
    { header: "Full-period target", width: 14, format: FORMAT.integer, value: (row) => row.fullPeriodTarget },
    percent("Equipment utilization", "equipmentUtilization", byMetric("EQUIPMENT_UTILIZATION")),
    percent("OEE", "oee"),
    percent("On-time delivery", "onTimeDelivery", byMetric("ON_TIME_DELIVERY")),
    percent("First-pass yield", "firstPassYield", byMetric("FIRST_PASS_YIELD")),
    days(byMetric("INVENTORY_DAYS")),
    { header: "Status", width: 12, value: (row) => STATUS_LABEL[row.status], status: (row) => row.status },
  ];
}

function trendColumns(periodHeader: string, report: ExportReport, hasProductFilter: boolean) {
  const columns: SheetColumn<TrendPoint>[] = [
    { header: periodHeader, width: 18, value: (row) => row.label },
    { header: "From", width: 13, format: FORMAT.date, value: (row) => dateCell(row.start) },
    { header: "To", width: 13, format: FORMAT.date, value: (row) => dateCell(row.end) },
    units("Planned", "productionTarget"),
    units("Actual", "actualProduction"),
    percent("Achievement", "productionAchievement"),
  ];
  // With a product filter these would still be plant-wide figures, so they are left out.
  if (!hasProductFilter) {
    columns.push(
      percent("Equipment utilization", "equipmentUtilization"),
      percent("OEE", "oee"),
      percent("On-time delivery", "onTimeDelivery"),
    );
  }
  columns.push(percent("First-pass yield", "firstPassYield"), days());
  if (report === "inventory") columns.push(currency("Average inventory value", "averageInventoryValue"));
  return columns;
}

const PRODUCT_COLUMNS: SheetColumn<ProductPerformance>[] = [
  { header: "Product", width: 30, value: (row) => row.name },
  { header: "SKU", width: 14, value: (row) => row.sku },
  { header: "Category", width: 20, value: (row) => row.category },
  units("Planned", "productionTarget"),
  units("Actual", "actualProduction"),
  units("Shortfall", "productionShortfall"),
  percent("Achievement", "productionAchievement", (row) => row.status),
  units("Defective", "defectiveUnits"),
  units("Reworked", "reworkedUnits"),
  percent("First-pass yield", "firstPassYield"),
  currency("Average inventory value", "averageInventoryValue"),
  currency("Cost of goods sold", "costOfGoodsSold"),
  days(),
];

const ALERT_STATUS = { ACTIVE: "Active", ACKNOWLEDGED: "Acknowledged", RESOLVED: "Resolved" } as const;

const ALERT_FORMAT = { percent: FORMAT.precisePercent, days: FORMAT.days, records: FORMAT.integer };
const alertUnit = (row: AlertItem) => ALERT_INFO[row.metricType].unit;
const alertFormat = (row: AlertItem) => ALERT_FORMAT[alertUnit(row)];
const alertValue = (row: AlertItem, value: number) =>
  alertUnit(row) === "percent" ? percentCell(value) : value;

const alertColumns = (timeZone: string): SheetColumn<AlertItem>[] => [
  { header: "Alert", width: 32, value: (row) => row.title },
  { header: "Factory", width: 32, value: (row) => row.factoryName },
  {
    header: "Severity",
    width: 12,
    value: (row) => (row.severity === "CRITICAL" ? "Critical" : "Warning"),
    status: (row) => (row.severity === "CRITICAL" ? "critical" : "warning"),
  },
  { header: "Status", width: 15, value: (row) => ALERT_STATUS[row.status] },
  { header: "Value", width: 12, format: alertFormat, value: (row) => alertValue(row, row.metricValue) },
  { header: "Limit", width: 12, format: alertFormat, value: (row) => alertValue(row, row.thresholdValue) },
  { header: "Shortfall (units)", width: 14, format: FORMAT.integer, value: (row) => row.shortfallQuantity },
  { header: "Period from", width: 13, format: FORMAT.date, value: (row) => dateCell(row.periodStart) },
  { header: "Period to", width: 13, format: FORMAT.date, value: (row) => dateCell(row.periodEnd) },
  {
    header: "Raised on",
    width: 13,
    format: FORMAT.date,
    value: (row) => dateCell(todayInTimezone(timeZone, new Date(row.createdAt))),
  },
  { header: "Acknowledged by", width: 20, value: (row) => row.acknowledgedBy },
  {
    header: "Resolved by",
    width: 20,
    value: (row) => row.resolvedBy ?? (row.status === "RESOLVED" ? "Automatic" : null),
  },
  { header: "Recommendation", width: 90, value: (row) => row.recommendation },
];

// ── Summary sheet ───────────────────────────────────────────────────────────

interface Figure {
  label: string;
  value: CellValue;
  format: string;
}

function supportingFigures(report: ExportReport, kpis: Kpis): Figure[] {
  const integer = (label: string, value: number): Figure => ({ label, value, format: FORMAT.integer });
  const rate = (label: string, value: number | null): Figure => ({
    label,
    value: percentCell(value),
    format: FORMAT.percent,
  });
  switch (report) {
    case "overview":
      return [integer("Shortfall (units)", kpis.productionShortfall), rate("OEE", kpis.oee)];
    case "production":
      return [
        integer("Shortfall (units)", kpis.productionShortfall),
        integer("Defective units", kpis.defectiveUnits),
        integer("Reworked units", kpis.reworkedUnits),
        rate("Defect rate", kpis.defectRate),
      ];
    case "equipment":
      return [
        rate("Availability", kpis.availability),
        integer("Downtime (machine hours)", kpis.downtimeHours),
      ];
    case "deliveries":
      return [
        integer("Orders delivered", kpis.deliveredOrders),
        integer("Orders delivered late", kpis.lateOrders),
      ];
    case "quality":
      return [
        integer("Units inspected", kpis.inspectedUnits),
        integer("Defective units", kpis.defectiveUnits),
        integer("Reworked units", kpis.reworkedUnits),
        rate("Defect rate", kpis.defectRate),
      ];
    case "inventory":
      return [
        { label: "Average inventory value", value: kpis.averageInventoryValue, format: FORMAT.currency },
        { label: "Cost of goods sold", value: kpis.costOfGoodsSold, format: FORMAT.currency },
      ];
  }
}

const CARD_FORMATS = {
  units: { value: FORMAT.integer, difference: FORMAT.signedInteger },
  percent: { value: FORMAT.percent, difference: FORMAT.points },
  days: { value: FORMAT.decimal, difference: FORMAT.signedDecimal },
} as const;

function writeSummary(
  workbook: ExcelJS.Workbook,
  options: {
    title: string;
    facts: [label: string, value: string][];
    cards: KpiCardData[];
    figures: Figure[];
    previousLabel: string;
  },
) {
  const sheet = workbook.addWorksheet("Summary", {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.getCell("A1").value = "Nexora Electronics Manufacturing Group";
  sheet.getCell("A1").font = { ...FONT, color: { argb: "FF5A6778" } };
  sheet.getCell("A2").value = options.title;
  sheet.getCell("A2").font = { ...FONT, bold: true, size: 16 };

  for (const address of ["A1", "A2"]) sheet.getCell(address).alignment = { horizontal: "left", indent: 1 };

  sheet.getRow(2).height = 24;

  let row = 4;
  for (const [label, value] of options.facts) {
    sheet.getCell(row, 1).value = label;
    sheet.getCell(row, 1).font = { ...FONT, color: { argb: "FF5A6778" } };
    sheet.getCell(row, 2).value = value;
    for (const column of [1, 2]) sheet.getCell(row, column).alignment = { horizontal: "left", indent: 1 };
    row += 1;
  }

  const cell = (card: KpiCardData, value: number | null) =>
    card.unit === "percent" ? percentCell(value) : value;
  row = writeTable<KpiCardData>(
    sheet,
    [
      {
        header: "KPI",
        width: 30,
        value: (card) => (card.unit === "units" ? `${card.label} (units)` : card.label),
      },
      {
        header: "Value",
        width: 18,
        format: (card) => CARD_FORMATS[card.unit].value,
        value: (card) => cell(card, card.value),
      },
      {
        header: "Target",
        width: 14,
        format: (card) => CARD_FORMATS[card.unit].value,
        value: (card) => cell(card, card.target),
      },
      {
        header: `Previous (${options.previousLabel})`,
        width: 26,
        format: (card) => CARD_FORMATS[card.unit].value,
        value: (card) =>
          card.value === null || card.difference === null ? null : cell(card, card.value - card.difference),
      },
      {
        header: "Difference",
        width: 14,
        format: (card) => CARD_FORMATS[card.unit].difference,
        value: (card) => card.difference,
      },
      {
        header: "Change",
        width: 12,
        format: FORMAT.signedPercent,
        value: (card) => percentCell(card.changePercent),
      },
      {
        header: "Status",
        width: 12,
        value: (card) => (card.status === "no_data" ? null : STATUS_LABEL[card.status]),
        status: (card) => card.status,
      },
    ],
    options.cards,
    row + 1,
  );
  writeTable<Figure>(
    sheet,
    [
      { header: "Other figures", width: 30, value: (figure) => figure.label },
      { header: "Value", width: 18, format: (figure) => figure.format, value: (figure) => figure.value },
    ],
    options.figures,
    row + 1,
  );
}

// ── Report ──────────────────────────────────────────────────────────────────

async function loadReport(report: ExportReport, query: PeriodQuery, filter: DimensionFilter) {
  if (report !== "overview") return getOperationsReport(report, query, filter);
  const overview = await getDashboardOverview(query, filter);
  return { ...overview, products: await getProductPerformance(overview.period, overview.thresholds, filter) };
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export async function buildReport(
  report: ExportReport,
  query: PeriodQuery,
  rawFilter: DimensionFilter,
): Promise<{ fileName: string; content: ArrayBuffer }> {
  const timeZone = process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE;
  const usesProduct = report !== "overview" && hasProducts(report);
  const filter = await resolveFilter({
    factoryId: rawFilter.factoryId,
    productId: usesProduct ? rawFilter.productId : undefined,
  });

  const [data, alerts, product, backlog] = await Promise.all([
    loadReport(report, query, filter),
    listAlerts(query, { factoryId: filter.factoryId, metricType: ALERT_METRIC[report] }, ALL_ALERTS),
    filter.productId
      ? prisma.product.findUnique({ where: { id: filter.productId }, select: { name: true, sku: true } })
      : null,
    report === "deliveries" ? getDeliveryBacklog(query, filter) : null,
  ]);
  const { period, cards, kpis, trend, products } = data;
  const factory = filter.factoryId ? data.factories[0] : null;
  // A product filter leaves out factories that do not build the product.
  const factories = product ? data.factories.filter(({ kpis }) => kpis.productionTarget > 0) : data.factories;

  const figures = supportingFigures(report, kpis);
  if (backlog) {
    figures.push(
      { label: "Orders still open", value: backlog.openOrders, format: FORMAT.integer },
      { label: "Open orders past due", value: backlog.overdueOrders, format: FORMAT.integer },
    );
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Nexora Manufacturing Intelligence";
  workbook.created = new Date();

  const isFactoryReport = report === "overview" && factory !== null;
  const title = isFactoryReport ? factory.name : TITLES[report];
  const facts: [string, string][] = [
    ["Period", `${period.label} (${formatRange(period)})`],
    [
      "Data through",
      period.elapsedDays === 0
        ? "This period has not started yet"
        : `${formatDay(period.effectiveEnd)}${period.isPartial ? `, day ${period.elapsedDays} of ${period.totalDays}. Targets are to date.` : ""}`,
    ],
    ["Factory", factory ? `${factory.name} (${factory.code})` : "All factories"],
  ];
  if (usesProduct) facts.push(["Product", product ? `${product.name} (${product.sku})` : "All products"]);
  facts.push(["Exported", `${formatTimestamp(workbook.created.toISOString(), timeZone)} (${timeZone})`]);

  writeSummary(workbook, { title, facts, cards, figures, previousLabel: period.previousLabel });
  addTableSheet(workbook, "Factories", factoryColumns(period.isPartial), factories);
  addTableSheet(
    workbook,
    "Trend",
    trendColumns(TREND_HEADER[trend.granularity], report, product !== null),
    trend.points,
  );
  if (hasProducts(report)) addTableSheet(workbook, "Products", PRODUCT_COLUMNS, products);
  // Alerts are raised per factory, not per product.
  addTableSheet(workbook, "Alerts", alertColumns(timeZone), alerts.items, { frozenColumns: 2 });

  const parts = ["nexora", isFactoryReport ? factory.code : TITLES[report]];
  if (factory && !isFactoryReport) parts.push(factory.code);
  if (product) parts.push(product.sku);
  parts.push(period.start, "to", period.effectiveEnd);
  return {
    fileName: `${slug(parts.join(" "))}.xlsx`,
    content: (await workbook.xlsx.writeBuffer()) as ArrayBuffer,
  };
}

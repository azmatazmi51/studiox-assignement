import { prisma } from "@/lib/prisma";
import { dayToDb, dbToDay } from "@/lib/date-filters";
import type { KpiKey } from "@/types/dashboard";
import type { DeliveryBacklog, Domain, OperationsReport, Paginated, RecordRows } from "@/types/operations";
import type { PeriodQuery, ReportingPeriod } from "@/types/reporting";
import { calculateKpis } from "./kpi.service";
import {
  buildCards,
  getFactoryPerformance,
  getProductPerformance,
  getTrend,
  resolveFilter,
  type DimensionFilter,
} from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";

const DOMAIN_CARDS: Record<Domain, KpiKey[]> = {
  production: ["totalProduction", "productionAchievement"],
  equipment: ["equipmentUtilization", "oee", "performance", "quality"],
  deliveries: ["onTimeDelivery"],
  quality: ["firstPassYield"],
  inventory: ["inventoryDays"],
};

/** Summary, trend and breakdowns for one operational area. */
export async function getOperationsReport(
  domain: Domain,
  query: PeriodQuery,
  rawFilter: DimensionFilter = {},
): Promise<OperationsReport> {
  const [context, thresholds, filter] = await Promise.all([
    resolvePeriodContext(query),
    getThresholds(),
    resolveFilter(rawFilter),
  ]);
  const hasProducts = domain !== "equipment" && domain !== "deliveries";
  const [performance, trend, products] = await Promise.all([
    getFactoryPerformance(context, thresholds, filter),
    getTrend(context.period, filter),
    hasProducts ? getProductPerformance(context.period, thresholds, filter) : [],
  ]);
  const kpis = calculateKpis(performance.current);
  return {
    period: context.period,
    thresholds,
    cards: buildCards(DOMAIN_CARDS[domain], performance, trend, thresholds),
    kpis,
    trend,
    factories: performance.factories,
    products,
  };
}

/** Orders still open at the end of the period's data, and those already past their due date. */
export async function getDeliveryBacklog(
  query: PeriodQuery,
  rawFilter: DimensionFilter = {},
): Promise<DeliveryBacklog> {
  const [{ period }, { factoryId }] = await Promise.all([
    resolvePeriodContext(query),
    resolveFilter(rawFilter),
  ]);
  if (period.elapsedDays === 0) return { openOrders: 0, overdueOrders: 0 };
  const asOf = dayToDb(period.effectiveEnd);
  const open = {
    factoryId,
    orderDate: { lte: asOf },
    OR: [{ actualDeliveryDate: null }, { actualDeliveryDate: { gt: asOf } }],
  };
  const [openOrders, overdueOrders] = await Promise.all([
    prisma.deliveryRecord.count({ where: open }),
    prisma.deliveryRecord.count({ where: { ...open, expectedDeliveryDate: { lt: asOf } } }),
  ]);
  return { openOrders, overdueOrders };
}

// ── Paginated source records ────────────────────────────────────────────────

interface PageQuery {
  page: number;
  pageSize: number;
}
interface RecordScope extends PageQuery {
  range: { gte: Date; lte: Date };
  factoryId?: string;
  productId?: string;
}

const factorySelect = { factory: { select: { code: true, name: true } } } as const;
const withProduct = { ...factorySelect, product: { select: { name: true } } } as const;

const paging = ({ page, pageSize }: PageQuery) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

type Loader<D extends Domain> = (scope: RecordScope) => Promise<{ items: RecordRows[D][]; total: number }>;

const loaders: { [D in Domain]: Loader<D> } = {
  async production(scope) {
    const where = {
      productionDate: scope.range,
      factoryId: scope.factoryId,
      productId: scope.productId,
    };
    const [rows, total] = await Promise.all([
      prisma.productionRecord.findMany({
        where,
        include: withProduct,
        orderBy: [{ productionDate: "desc" }, { factory: { code: "asc" } }, { id: "asc" }],
        ...paging(scope),
      }),
      prisma.productionRecord.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        date: dbToDay(row.productionDate),
        factoryCode: row.factory.code,
        factoryName: row.factory.name,
        product: row.product.name,
        planned: row.plannedQuantity,
        actual: row.actualQuantity,
        defective: row.defectiveQuantity,
        shift: row.shift,
      })),
    };
  },

  async equipment(scope) {
    const where = { recordDate: scope.range, factoryId: scope.factoryId };
    const [rows, total] = await Promise.all([
      prisma.equipmentRecord.findMany({
        where,
        include: factorySelect,
        orderBy: [{ recordDate: "desc" }, { factory: { code: "asc" } }],
        ...paging(scope),
      }),
      prisma.equipmentRecord.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        date: dbToDay(row.recordDate),
        factoryCode: row.factory.code,
        factoryName: row.factory.name,
        availableMinutes: row.availableMinutes,
        operatingMinutes: row.operatingMinutes,
        downtimeMinutes: row.downtimeMinutes,
        totalUnits: row.totalUnits,
        goodUnits: row.goodUnits,
      })),
    };
  },

  async deliveries(scope) {
    const where = { actualDeliveryDate: scope.range, factoryId: scope.factoryId };
    const [rows, total] = await Promise.all([
      prisma.deliveryRecord.findMany({
        where,
        include: factorySelect,
        orderBy: [{ actualDeliveryDate: "desc" }, { orderId: "desc" }],
        ...paging(scope),
      }),
      prisma.deliveryRecord.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        date: dbToDay(row.actualDeliveryDate!), // the range filter excludes nulls
        factoryCode: row.factory.code,
        factoryName: row.factory.name,
        orderId: row.orderId,
        customer: row.customerName,
        quantity: row.orderedQuantity,
        orderDate: dbToDay(row.orderDate),
        expectedDate: dbToDay(row.expectedDeliveryDate),
        status: row.deliveryStatus,
      })),
    };
  },

  async quality(scope) {
    const where = {
      inspectionDate: scope.range,
      factoryId: scope.factoryId,
      productId: scope.productId,
    };
    const [rows, total] = await Promise.all([
      prisma.qualityRecord.findMany({
        where,
        include: withProduct,
        orderBy: [{ inspectionDate: "desc" }, { factory: { code: "asc" } }, { id: "asc" }],
        ...paging(scope),
      }),
      prisma.qualityRecord.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        date: dbToDay(row.inspectionDate),
        factoryCode: row.factory.code,
        factoryName: row.factory.name,
        product: row.product.name,
        inspected: row.totalInspected,
        firstPass: row.passedFirstTime,
        defective: row.defectiveUnits,
        reworked: row.reworkedUnits,
      })),
    };
  },

  async inventory(scope) {
    const where = {
      snapshotDate: scope.range,
      factoryId: scope.factoryId,
      productId: scope.productId,
    };
    const [rows, total] = await Promise.all([
      prisma.inventoryRecord.findMany({
        where,
        include: withProduct,
        orderBy: [{ snapshotDate: "desc" }, { factory: { code: "asc" } }, { id: "asc" }],
        ...paging(scope),
      }),
      prisma.inventoryRecord.count({ where }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        date: dbToDay(row.snapshotDate),
        factoryCode: row.factory.code,
        factoryName: row.factory.name,
        product: row.product.name,
        opening: row.openingQuantity,
        received: row.receivedQuantity,
        issued: row.issuedQuantity,
        damaged: row.damagedQuantity,
        closing: row.closingQuantity,
        value: row.inventoryValue.toNumber(),
      })),
    };
  },
};

export async function getRecords<D extends Domain>(
  domain: D,
  query: PeriodQuery,
  rawFilter: DimensionFilter,
  { page, pageSize }: PageQuery,
): Promise<Paginated<RecordRows[D]> & { period: ReportingPeriod }> {
  const [{ period }, filter] = await Promise.all([resolvePeriodContext(query), resolveFilter(rawFilter)]);
  const { items, total } = await loaders[domain]({
    ...filter,
    page,
    pageSize,
    range: { gte: dayToDb(period.start), lte: dayToDb(period.end) },
  });
  return {
    period,
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

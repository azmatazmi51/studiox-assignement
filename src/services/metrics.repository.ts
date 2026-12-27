/**
 * Aggregation queries. All filtering and summing happens in PostgreSQL; callers get
 * additive `MetricSums` per group and derive ratios through kpi.service.
 */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { MetricSums } from "@/types/metrics";
import type { DayRange } from "@/types/reporting";
import { EMPTY_SUMS } from "./kpi.service";

type GroupBy = "factory" | "product" | "bucket" | "total";

export interface SumsQuery {
  /** Contiguous, non-overlapping ranges. Pass one range unless grouping by bucket. */
  ranges: readonly DayRange[];
  groupBy: GroupBy;
  factoryId?: string;
  /** Applies to production, quality and inventory; equipment and orders are plant-wide. */
  productId?: string;
}

const sql = Prisma.sql;

/** Group key as text. Fixed fragments only; nothing here comes from user input. */
function groupKey(groupBy: GroupBy): Prisma.Sql {
  switch (groupBy) {
    case "factory":
      return sql`r."factoryId"`;
    case "product":
      return sql`r."productId"`;
    case "bucket":
      return sql`b.idx::text`;
    case "total":
      return sql`'total'::text`;
  }
}

function dimensionFilter(query: SumsQuery, hasProduct: boolean): Prisma.Sql {
  const conditions = [sql`TRUE`];
  if (query.factoryId) conditions.push(sql`r."factoryId" = ${query.factoryId}`);
  if (hasProduct && query.productId) conditions.push(sql`r."productId" = ${query.productId}`);
  return Prisma.join(conditions, " AND ");
}

function buckets(ranges: readonly DayRange[]): Prisma.Sql {
  return sql`(
    SELECT s, e, idx - 1 AS idx
    FROM unnest(${ranges.map((r) => r.start)}::date[], ${ranges.map((r) => r.end)}::date[])
      WITH ORDINALITY AS t(s, e, idx)
  )`;
}

type Row<K extends keyof MetricSums> = { key: string } & Record<K, number>;

// Shares of a target are fractions. They are rounded after summing, because the order in which
// PostgreSQL adds floats varies and would change the last digits from one query to the next.

/** The full plan: monthly targets prorated by day, except on days with a target of their own. */
const scheduleQuery = (q: SumsQuery) => prisma.$queryRaw<Row<"scheduledQuantity">[]>`
  SELECT ${groupKey(q.groupBy)} AS key,
         ROUND(SUM(CASE r."targetPeriod"
               WHEN 'DAILY' THEN r."targetQuantity"::float8
               ELSE r."targetQuantity"::float8 / (r."endDate" - r."startDate" + 1)
                 * (LEAST(r."endDate", b.e) - GREATEST(r."startDate", b.s) + 1 - (
                     SELECT COUNT(*) FROM "ProductionTarget" d
                     WHERE d."targetPeriod" = 'DAILY'
                       AND d."factoryId" = r."factoryId" AND d."productId" = r."productId"
                       AND d."startDate" BETWEEN GREATEST(r."startDate", b.s) AND LEAST(r."endDate", b.e)))
             END)::numeric, 4)::float8 AS "scheduledQuantity"
  FROM "ProductionTarget" r
  JOIN ${buckets(q.ranges)} b ON r."startDate" <= b.e AND r."endDate" >= b.s
  WHERE ${dimensionFilter(q, true)}
  GROUP BY 1`;

/** Output together with the target of exactly the shifts it was reported for. */
const productionQuery = (q: SumsQuery) => prisma.$queryRaw<
  Row<"plannedQuantity" | "actualQuantity" | "defectiveQuantity" | "targetQuantity" | "reportedDays">[]
>`
  SELECT ${groupKey(q.groupBy)} AS key,
         SUM(r."plannedQuantity")::float8   AS "plannedQuantity",
         SUM(r."actualQuantity")::float8    AS "actualQuantity",
         SUM(r."defectiveQuantity")::float8 AS "defectiveQuantity",
         COUNT(DISTINCT r."productionDate")::float8 AS "reportedDays",
         ROUND(COALESCE(SUM(
           COALESCE(d."targetQuantity"::float8,
                    m."targetQuantity"::float8 / (m."endDate" - m."startDate" + 1))
           / (CASE r.shift WHEN 'FULL_DAY' THEN 1 ELSE 3 END)), 0)::numeric, 4)::float8 AS "targetQuantity"
  FROM "ProductionRecord" r
  JOIN ${buckets(q.ranges)} b ON r."productionDate" BETWEEN b.s AND b.e
  LEFT JOIN "ProductionTarget" m
    ON m."factoryId" = r."factoryId" AND m."productId" = r."productId" AND m."targetPeriod" = 'MONTHLY'
   AND m."startDate" = date_trunc('month', r."productionDate"::timestamp)::date
  LEFT JOIN "ProductionTarget" d
    ON d."factoryId" = r."factoryId" AND d."productId" = r."productId" AND d."targetPeriod" = 'DAILY'
   AND d."startDate" = r."productionDate"
  WHERE ${dimensionFilter(q, true)}
  GROUP BY 1`;

const equipmentQuery = (q: SumsQuery) => prisma.$queryRaw<
  Row<
    | "availableMinutes"
    | "operatingMinutes"
    | "downtimeMinutes"
    | "idealMinutes"
    | "equipmentUnits"
    | "goodUnits"
  >[]
>`
  SELECT ${groupKey(q.groupBy)} AS key,
         SUM(r."availableMinutes")::float8    AS "availableMinutes",
         SUM(r."operatingMinutes")::float8    AS "operatingMinutes",
         SUM(r."downtimeMinutes")::float8     AS "downtimeMinutes",
         SUM(r."idealProductionTime")::float8 AS "idealMinutes",
         SUM(r."totalUnits")::float8          AS "equipmentUnits",
         SUM(r."goodUnits")::float8           AS "goodUnits"
  FROM "EquipmentRecord" r
  JOIN ${buckets(q.ranges)} b ON r."recordDate" BETWEEN b.s AND b.e
  WHERE ${dimensionFilter(q, false)}
  GROUP BY 1`;

const deliveryQuery = (q: SumsQuery) => prisma.$queryRaw<Row<"deliveredOrders" | "onTimeOrders">[]>`
  SELECT ${groupKey(q.groupBy)} AS key,
         COUNT(*)::float8 AS "deliveredOrders",
         COUNT(*) FILTER (WHERE r."deliveryStatus" = 'ON_TIME')::float8 AS "onTimeOrders"
  FROM "DeliveryRecord" r
  JOIN ${buckets(q.ranges)} b ON r."actualDeliveryDate" BETWEEN b.s AND b.e
  WHERE ${dimensionFilter(q, false)}
  GROUP BY 1`;

const qualityQuery = (q: SumsQuery) => prisma.$queryRaw<
  Row<"inspectedUnits" | "firstPassUnits" | "reworkedQuantity">[]
>`
  SELECT ${groupKey(q.groupBy)} AS key,
         SUM(r."totalInspected")::float8  AS "inspectedUnits",
         SUM(r."passedFirstTime")::float8 AS "firstPassUnits",
         SUM(r."reworkedUnits")::float8   AS "reworkedQuantity"
  FROM "QualityRecord" r
  JOIN ${buckets(q.ranges)} b ON r."inspectionDate" BETWEEN b.s AND b.e
  WHERE ${dimensionFilter(q, true)}
  GROUP BY 1`;

const inventoryQuery = (q: SumsQuery) => prisma.$queryRaw<
  Row<"inventoryValueSum" | "inventoryDayCount" | "costOfGoodsSold">[]
>`
  SELECT ${groupKey(q.groupBy)} AS key,
         SUM(r."inventoryValue")::float8                AS "inventoryValueSum",
         COUNT(DISTINCT r."snapshotDate")::float8       AS "inventoryDayCount",
         SUM(r."issuedQuantity" * p."unitCost")::float8 AS "costOfGoodsSold"
  FROM "InventoryRecord" r
  JOIN "Product" p ON p.id = r."productId"
  JOIN ${buckets(q.ranges)} b ON r."snapshotDate" BETWEEN b.s AND b.e
  WHERE ${dimensionFilter(q, true)}
  GROUP BY 1`;

/** Sums per group key. Groups without any data are absent from the map. */
export async function fetchMetricSums(query: SumsQuery): Promise<Map<string, MetricSums>> {
  const queries: Promise<Row<never>[]>[] = [
    scheduleQuery(query),
    productionQuery(query),
    qualityQuery(query),
    inventoryQuery(query),
  ];
  // Machine time and customer orders are not recorded per product.
  if (query.groupBy !== "product") queries.push(equipmentQuery(query), deliveryQuery(query));

  const result = new Map<string, MetricSums>();
  for (const { key, ...values } of (await Promise.all(queries)).flat()) {
    result.set(key, { ...(result.get(key) ?? EMPTY_SUMS), ...values });
  }
  return result;
}

/** Targets only, used for full-period targets that extend past today. */
export async function fetchTargets(query: SumsQuery): Promise<Map<string, number>> {
  const rows = await scheduleQuery(query);
  return new Map(rows.map((row) => [row.key, row.scheduledQuantity]));
}

/** First and last day with production data. */
export async function fetchDataCoverage(): Promise<DayRange | null> {
  const [row] = await prisma.$queryRaw<{ start: string | null; end: string | null }[]>`
    SELECT MIN("productionDate")::text AS start, MAX("productionDate")::text AS "end"
    FROM "ProductionRecord"`;
  return row?.start && row.end ? { start: row.start, end: row.end } : null;
}

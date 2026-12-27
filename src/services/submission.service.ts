/** What each factory should submit for a day, and what it has submitted so far. */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { SHIFTS, SHIFT_LABELS, dayTarget, openShifts, type Shift } from "@/lib/planning";
import type { Day, DayRange } from "@/types/reporting";
import type { DaySubmissions, ProductPlan, SubmissionItem } from "@/types/submission";

interface PlanRow {
  factoryId: string;
  factoryCode: string;
  factoryName: string;
  day: Day;
  productId: string;
  sku: string;
  name: string;
  unitCost: number;
  monthly: number | null;
  daily: number | null;
  shifts: Shift[] | null;
  produced: number;
  goodUnits: number;
  hasQuality: boolean;
  hasInventory: boolean;
  previousClosing: number | null;
  hasEquipment: boolean;
}

/** One row per factory, day and product with a target. */
const planQuery = (range: DayRange, factoryId?: string) => prisma.$queryRaw<PlanRow[]>`
  SELECT f.id AS "factoryId", f.code AS "factoryCode", f.name AS "factoryName", d.day::date::text AS day,
         p.id AS "productId", p.sku, p.name, p."unitCost"::float8 AS "unitCost", t.monthly, t.daily,
         r.shifts, COALESCE(r.produced, 0) AS produced, COALESCE(r.good, 0) AS "goodUnits",
         EXISTS (SELECT 1 FROM "QualityRecord" q WHERE q."factoryId" = f.id AND q."productId" = p.id
                   AND q."inspectionDate" = d.day::date) AS "hasQuality",
         EXISTS (SELECT 1 FROM "InventoryRecord" i WHERE i."factoryId" = f.id AND i."productId" = p.id
                   AND i."snapshotDate" = d.day::date) AS "hasInventory",
         (SELECT i."closingQuantity" FROM "InventoryRecord" i WHERE i."factoryId" = f.id
             AND i."productId" = p.id AND i."snapshotDate" < d.day::date
           ORDER BY i."snapshotDate" DESC LIMIT 1) AS "previousClosing",
         EXISTS (SELECT 1 FROM "EquipmentRecord" e WHERE e."factoryId" = f.id
                   AND e."recordDate" = d.day::date) AS "hasEquipment"
  FROM generate_series(${range.start}::date, ${range.end}::date, interval '1 day') AS d(day)
  JOIN LATERAL (
    SELECT "factoryId", "productId",
           MAX("targetQuantity") FILTER (WHERE "targetPeriod" = 'MONTHLY') AS monthly,
           MAX("targetQuantity") FILTER (WHERE "targetPeriod" = 'DAILY') AS daily
    FROM "ProductionTarget"
    WHERE d.day::date BETWEEN "startDate" AND "endDate"
      AND ${factoryId ? Prisma.sql`"factoryId" = ${factoryId}` : Prisma.sql`TRUE`}
    GROUP BY 1, 2
  ) t ON TRUE
  JOIN "Factory" f ON f.id = t."factoryId"
  JOIN "Product" p ON p.id = t."productId"
  LEFT JOIN LATERAL (
    SELECT array_agg(shift::text) AS shifts, SUM("actualQuantity")::int AS produced,
           SUM("actualQuantity" - "defectiveQuantity")::int AS good
    FROM "ProductionRecord"
    WHERE "factoryId" = f.id AND "productId" = p.id AND "productionDate" = d.day::date
  ) r ON TRUE
  ORDER BY d.day, f.code, p.sku`;

function checklist(products: ProductPlan[], hasEquipment: boolean): SubmissionItem[] {
  // A target of 0 marks a day without production, such as a holiday.
  const expected = products.filter(({ target }) => target > 0);
  if (expected.length === 0) return [];
  return [
    ...expected.map(({ name, shifts }): SubmissionItem => {
      const open = openShifts(shifts);
      const started = shifts.length > 0;
      const waiting = SHIFTS.filter((shift) => open.includes(shift)).map((shift) => SHIFT_LABELS[shift]);
      return {
        domain: "production",
        label:
          started && open.length > 0
            ? `Production of ${name} (${waiting.join(", ")})`
            : `Production of ${name}`,
        done: open.length === 0,
        started,
      };
    }),
    { domain: "equipment", label: "Equipment record", done: hasEquipment },
    ...expected.map(({ name, hasQuality }): SubmissionItem => ({
      domain: "quality",
      label: `Quality inspection of ${name}`,
      done: hasQuality,
    })),
    ...expected.map(({ name, hasInventory }): SubmissionItem => ({
      domain: "inventory",
      label: `Stock count of ${name}`,
      done: hasInventory,
    })),
  ];
}

export async function getDaySubmissions(range: DayRange, factoryId?: string): Promise<DaySubmissions[]> {
  const groups = Map.groupBy(await planQuery(range, factoryId), (row) => `${row.day} ${row.factoryCode}`);
  return [...groups.values()].map((rows) => {
    const { factoryId, factoryCode, factoryName, day, hasEquipment } = rows[0];
    const products = rows.map((row): ProductPlan => ({
      productId: row.productId,
      sku: row.sku,
      name: row.name,
      unitCost: row.unitCost,
      target: dayTarget(day, row.monthly, row.daily),
      shifts: row.shifts ?? [],
      produced: row.produced,
      goodUnits: row.goodUnits,
      hasQuality: row.hasQuality,
      hasInventory: row.hasInventory,
      previousClosing: row.previousClosing,
    }));
    return {
      factoryId,
      factoryCode,
      factoryName,
      day,
      target: products.reduce((sum, product) => sum + product.target, 0),
      produced: products.reduce((sum, product) => sum + product.produced, 0),
      products,
      hasEquipment,
      items: checklist(products, hasEquipment),
    };
  });
}

/** One factory on one day. Without any target there is nothing to submit. */
export async function getFactoryDay(factoryId: string, day: Day): Promise<DaySubmissions | null> {
  return (await getDaySubmissions({ start: day, end: day }, factoryId))[0] ?? null;
}

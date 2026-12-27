/**
 * Operational records entered by the factories: submit, correct and void.
 *
 * Each change runs in one transaction with its audit entry and live notification. Alerts are
 * evaluated after the commit: they are derived data, and the scheduler repeats the check.
 */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, dayToDb, dbToDay, todayInTimezone } from "@/lib/date-filters";
import { canAccessFactory } from "@/lib/access";
import { ConflictError, ForbiddenError, InvalidInputError, NotFoundError } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { ENTRY_WINDOW_DAYS, correctionRefusal, firstEntryDay, openShifts, shiftTarget } from "@/lib/planning";
import { closingStock } from "@/lib/validations/entries";
import type { AuditEntity } from "@/types/audit";
import type { SessionUser } from "@/types/auth";
import type { CorrectionInput, EntryInput, EntryRecord, EntryResult } from "@/types/entry";
import type { Domain, Paginated } from "@/types/operations";
import type { Day } from "@/types/reporting";
import type { ProductPlan } from "@/types/submission";
import { evaluateFactoryDay } from "./alert.service";
import { recordAudit, type Snapshot } from "./audit.service";
import { publishEvent } from "./events.service";
import { getFactoryPerformance } from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";
import { getFactoryDay } from "./submission.service";

type Tx = Prisma.TransactionClient;

/** A stored record in the one shape the shared workflow needs. */
interface Stored {
  id: string;
  factoryId: string;
  day: Day;
  title: string;
  values: EntryRecord["values"];
  version: number;
  submittedBy: string | null;
  updatedAt: Date;
  /** An order that is still under way is updated, not corrected. */
  isOpen: boolean;
}

interface Context {
  factoryId: string;
  userId: string;
  today: Day;
}

interface Page {
  factoryId: string;
  since: Date;
  skip: number;
  take: number;
}

interface EntryModule<D extends Domain> {
  entity: AuditEntity;
  noun: string;
  find: (tx: Tx, id: string) => Promise<Stored | null>;
  list: (page: Page) => Promise<{ rows: Stored[]; total: number }>;
  /** Day to lock and to check against the entry window. */
  dayOf: (input: EntryInput<D>) => Day;
  insert: (tx: Tx, context: Context, input: EntryInput<D>) => Promise<string>;
  /** Returns the number of rows changed: 0 when the version is stale. */
  update: (tx: Tx, context: Context, stored: Stored, input: CorrectionInput<D>) => Promise<number>;
  remove: (tx: Tx, where: { id: string; version: number }) => Promise<number>;
}

const today = () => todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
const include = { submittedBy: { select: { name: true } } } as const;
const withProduct = { ...include, product: { select: { name: true } } } as const;
const bump = { version: { increment: 1 } } as const;

const base = (row: {
  id: string;
  factoryId: string;
  version: number;
  updatedAt: Date;
  submittedBy: { name: string } | null;
}) => ({
  id: row.id,
  factoryId: row.factoryId,
  version: row.version,
  updatedAt: row.updatedAt,
  submittedBy: row.submittedBy?.name ?? null,
  isOpen: false,
});

async function productPlan(factoryId: string, day: Day, productId: string): Promise<ProductPlan> {
  const plan = await getFactoryDay(factoryId, day);
  const product = plan?.products.find((item) => item.productId === productId || item.sku === productId);
  if (!product) {
    throw new InvalidInputError(
      "productId",
      "Management has not assigned a target for this product on this day.",
    );
  }
  return product;
}

/** Units and ideal run time of the equipment record always follow the day's production. */
const syncEquipment = (tx: Tx, factoryId: string, day: Day) => tx.$executeRaw`
  UPDATE "EquipmentRecord" e
  SET "idealProductionTime" = LEAST(s.ideal, e."operatingMinutes"), "totalUnits" = s.total, "goodUnits" = s.good
  FROM (
    SELECT COALESCE(SUM(r."actualQuantity" * p."idealCycleMinutes"), 0) AS ideal,
           COALESCE(SUM(r."actualQuantity"), 0) AS total,
           COALESCE(SUM(r."actualQuantity" - r."defectiveQuantity"), 0) AS good
    FROM "ProductionRecord" r JOIN "Product" p ON p.id = r."productId"
    WHERE r."factoryId" = ${factoryId} AND r."productionDate" = ${day}::date
  ) s
  WHERE e."factoryId" = ${factoryId} AND e."recordDate" = ${day}::date`;

async function checkOutput(tx: Tx, factoryId: string, actualQuantity: number) {
  const { monthlyCapacity } = await tx.factory.findUniqueOrThrow({ where: { id: factoryId } });
  if (actualQuantity > monthlyCapacity) {
    throw new InvalidInputError(
      "actualQuantity",
      `This is more than the plant can build in a month (${monthlyCapacity.toLocaleString("en-US")} units).`,
    );
  }
}

async function checkMinutes(tx: Tx, factoryId: string, availableMinutes: number) {
  const { activeMachines } = await tx.factory.findUniqueOrThrow({ where: { id: factoryId } });
  const limit = activeMachines * 1440;
  if (availableMinutes > limit) {
    throw new InvalidInputError(
      "availableMinutes",
      `${activeMachines} machines have at most ${limit.toLocaleString("en-US")} minutes in a day.`,
    );
  }
}

async function stockValues(
  tx: Tx,
  factoryId: string,
  productId: string,
  day: Day,
  input: CorrectionInput<"inventory"> | EntryInput<"inventory">,
) {
  const [product, previous] = await Promise.all([
    tx.product.findUniqueOrThrow({ where: { id: productId } }),
    tx.inventoryRecord.findFirst({
      where: { factoryId, productId, snapshotDate: { lt: dayToDb(day) } },
      orderBy: { snapshotDate: "desc" },
    }),
  ]);
  if (previous && previous.closingQuantity !== input.openingQuantity && !input.remarks) {
    throw new InvalidInputError(
      "remarks",
      `The last closing stock was ${previous.closingQuantity.toLocaleString("en-US")}. Explain the difference here.`,
    );
  }
  const closingQuantity = closingStock(input);
  return {
    openingQuantity: input.openingQuantity,
    receivedQuantity: input.receivedQuantity,
    issuedQuantity: input.issuedQuantity,
    damagedQuantity: input.damagedQuantity,
    closingQuantity,
    inventoryValue: product.unitCost.mul(closingQuantity),
    remarks: input.remarks ?? null,
  };
}

function orderValues(input: CorrectionInput<"deliveries">, context: Context, stored?: Stored) {
  const { actualDate, expectedDate, orderDate } = input;
  if (orderDate > context.today) throw new InvalidInputError("orderDate", "Cannot be in the future.");
  if (actualDate && actualDate > context.today) {
    throw new InvalidInputError("actualDate", "Cannot be in the future.");
  }
  if (actualDate && actualDate !== stored?.values.actualDate && actualDate < firstEntryDay(context.today)) {
    throw new InvalidInputError("actualDate", `Cannot be more than ${ENTRY_WINDOW_DAYS} days ago.`);
  }
  return {
    customerName: input.customerName,
    orderedQuantity: input.orderedQuantity,
    orderDate: dayToDb(orderDate),
    expectedDeliveryDate: dayToDb(expectedDate),
    actualDeliveryDate: actualDate ? dayToDb(actualDate) : null,
    dispatchStatus: input.dispatchStatus,
    deliveryStatus: !actualDate
      ? ("PENDING" as const)
      : actualDate <= expectedDate
        ? ("ON_TIME" as const)
        : ("LATE" as const),
    remarks: input.remarks ?? null,
  };
}

const equipmentValues = (input: CorrectionInput<"equipment"> | EntryInput<"equipment">) => ({
  availableMinutes: input.availableMinutes,
  operatingMinutes: input.operatingMinutes,
  downtimeMinutes: input.downtimeMinutes,
  downtimeReason: input.downtimeMinutes > 0 ? input.downtimeReason : null,
  equipmentStatus: input.equipmentStatus,
  remarks: input.remarks ?? null,
});

const qualityValues = (input: CorrectionInput<"quality"> | EntryInput<"quality">) => ({
  totalInspected: input.totalInspected,
  passedFirstTime: input.passedFirstTime,
  defectiveUnits: input.defectiveUnits,
  reworkedUnits: input.reworkedUnits,
  rejectionReasons: input.rejectionReasons,
  remarks: input.remarks ?? null,
});

// ── One module per kind of record ───────────────────────────────────────────

type ProductionRow = Prisma.ProductionRecordGetPayload<{ include: typeof withProduct }>;
type EquipmentRow = Prisma.EquipmentRecordGetPayload<{ include: typeof include }>;
type DeliveryRow = Prisma.DeliveryRecordGetPayload<{ include: typeof include }>;
type QualityRow = Prisma.QualityRecordGetPayload<{ include: typeof withProduct }>;
type InventoryRow = Prisma.InventoryRecordGetPayload<{ include: typeof withProduct }>;

const fromProduction = (row: ProductionRow): Stored => ({
  ...base(row),
  day: dbToDay(row.productionDate),
  title: row.product.name,
  values: {
    date: dbToDay(row.productionDate),
    productId: row.productId,
    shift: row.shift,
    plannedQuantity: row.plannedQuantity,
    actualQuantity: row.actualQuantity,
    defectiveQuantity: row.defectiveQuantity,
    remarks: row.remarks,
  },
});

const fromEquipment = (row: EquipmentRow): Stored => ({
  ...base(row),
  day: dbToDay(row.recordDate),
  title: "Equipment record",
  values: {
    date: dbToDay(row.recordDate),
    availableMinutes: row.availableMinutes,
    operatingMinutes: row.operatingMinutes,
    downtimeMinutes: row.downtimeMinutes,
    downtimeReason: row.downtimeReason,
    equipmentStatus: row.equipmentStatus,
    remarks: row.remarks,
  },
});

const fromDelivery = (row: DeliveryRow): Stored => ({
  ...base(row),
  day: dbToDay(row.actualDeliveryDate ?? row.orderDate),
  title: row.orderId,
  isOpen: row.dispatchStatus !== "DELIVERED",
  values: {
    orderId: row.orderId,
    customerName: row.customerName,
    orderedQuantity: row.orderedQuantity,
    orderDate: dbToDay(row.orderDate),
    expectedDate: dbToDay(row.expectedDeliveryDate),
    dispatchStatus: row.dispatchStatus,
    actualDate: row.actualDeliveryDate && dbToDay(row.actualDeliveryDate),
    remarks: row.remarks,
  },
});

const fromQuality = (row: QualityRow): Stored => ({
  ...base(row),
  day: dbToDay(row.inspectionDate),
  title: row.product.name,
  values: {
    date: dbToDay(row.inspectionDate),
    productId: row.productId,
    totalInspected: row.totalInspected,
    passedFirstTime: row.passedFirstTime,
    defectiveUnits: row.defectiveUnits,
    reworkedUnits: row.reworkedUnits,
    rejectionReasons: row.rejectionReasons,
    remarks: row.remarks,
  },
});

const fromInventory = (row: InventoryRow): Stored => ({
  ...base(row),
  day: dbToDay(row.snapshotDate),
  title: row.product.name,
  values: {
    date: dbToDay(row.snapshotDate),
    productId: row.productId,
    openingQuantity: row.openingQuantity,
    receivedQuantity: row.receivedQuantity,
    issuedQuantity: row.issuedQuantity,
    damagedQuantity: row.damagedQuantity,
    closingQuantity: row.closingQuantity,
    remarks: row.remarks,
  },
});

const modules: { [D in Domain]: EntryModule<D> } = {
  production: {
    entity: "PRODUCTION",
    noun: "production",
    dayOf: (input) => input.date,
    async find(tx, id) {
      const row = await tx.productionRecord.findUnique({ where: { id }, include: withProduct });
      return row && fromProduction(row);
    },
    async list({ factoryId, since, skip, take }) {
      const where = { factoryId, productionDate: { gte: since } };
      const [rows, total] = await Promise.all([
        prisma.productionRecord.findMany({
          where,
          include: withProduct,
          orderBy: [{ productionDate: "desc" }, { product: { name: "asc" } }, { shift: "asc" }],
          skip,
          take,
        }),
        prisma.productionRecord.count({ where }),
      ]);
      return { rows: rows.map(fromProduction), total };
    },
    async insert(tx, { factoryId, userId }, input) {
      const product = await productPlan(factoryId, input.date, input.productId);
      if (!openShifts(product.shifts).includes(input.shift)) {
        throw new ConflictError(
          product.shifts.includes(input.shift)
            ? `This shift is already submitted for ${product.name}. Correct the existing record instead.`
            : `${product.name} already has records for this day. A full-day record and shift records cannot be mixed.`,
        );
      }
      await checkOutput(tx, factoryId, input.actualQuantity);
      const { id } = await tx.productionRecord.create({
        data: {
          factoryId,
          productId: product.productId,
          productionDate: dayToDb(input.date),
          shift: input.shift,
          plannedQuantity: shiftTarget(product.target, input.shift),
          actualQuantity: input.actualQuantity,
          defectiveQuantity: input.defectiveQuantity,
          remarks: input.remarks,
          submittedById: userId,
        },
      });
      return id;
    },
    async update(tx, { factoryId }, { id, day, values }, input) {
      const product = await productPlan(factoryId, day, values.productId as string);
      await checkOutput(tx, factoryId, input.actualQuantity);
      const { count } = await tx.productionRecord.updateMany({
        where: { id, version: input.version },
        data: {
          plannedQuantity: shiftTarget(product.target, values.shift as EntryInput<"production">["shift"]),
          actualQuantity: input.actualQuantity,
          defectiveQuantity: input.defectiveQuantity,
          remarks: input.remarks ?? null,
          ...bump,
        },
      });
      return count;
    },
    remove: async (tx, where) => (await tx.productionRecord.deleteMany({ where })).count,
  },

  equipment: {
    entity: "EQUIPMENT",
    noun: "equipment time",
    dayOf: (input) => input.date,
    async find(tx, id) {
      const row = await tx.equipmentRecord.findUnique({ where: { id }, include });
      return row && fromEquipment(row);
    },
    async list({ factoryId, since, skip, take }) {
      const where = { factoryId, recordDate: { gte: since } };
      const [rows, total] = await Promise.all([
        prisma.equipmentRecord.findMany({ where, include, orderBy: { recordDate: "desc" }, skip, take }),
        prisma.equipmentRecord.count({ where }),
      ]);
      return { rows: rows.map(fromEquipment), total };
    },
    async insert(tx, { factoryId, userId }, input) {
      await checkMinutes(tx, factoryId, input.availableMinutes);
      const { id } = await tx.equipmentRecord.create({
        data: {
          ...equipmentValues(input),
          factoryId,
          recordDate: dayToDb(input.date),
          submittedById: userId,
          // Filled in from production by syncEquipment before the transaction ends.
          idealProductionTime: 0,
          totalUnits: 0,
          goodUnits: 0,
        },
      });
      return id;
    },
    async update(tx, { factoryId }, { id }, input) {
      await checkMinutes(tx, factoryId, input.availableMinutes);
      const { count } = await tx.equipmentRecord.updateMany({
        where: { id, version: input.version },
        data: { ...equipmentValues(input), ...bump },
      });
      return count;
    },
    remove: async (tx, where) => (await tx.equipmentRecord.deleteMany({ where })).count,
  },

  deliveries: {
    entity: "DELIVERY",
    noun: "an order",
    dayOf: (input) => input.actualDate ?? input.orderDate,
    async find(tx, id) {
      const row = await tx.deliveryRecord.findUnique({ where: { id }, include });
      return row && fromDelivery(row);
    },
    async list({ factoryId, since, skip, take }) {
      const where: Prisma.DeliveryRecordWhereInput = {
        factoryId,
        OR: [{ actualDeliveryDate: null }, { actualDeliveryDate: { gte: since } }],
      };
      const [rows, total] = await Promise.all([
        prisma.deliveryRecord.findMany({
          where,
          include,
          orderBy: [
            { actualDeliveryDate: { sort: "desc", nulls: "first" } },
            { expectedDeliveryDate: "asc" },
            { orderId: "asc" },
          ],
          skip,
          take,
        }),
        prisma.deliveryRecord.count({ where }),
      ]);
      return { rows: rows.map(fromDelivery), total };
    },
    async insert(tx, context, input) {
      const { id } = await tx.deliveryRecord.create({
        data: {
          ...orderValues({ ...input, version: 1 }, context),
          orderId: input.orderId,
          factoryId: context.factoryId,
          submittedById: context.userId,
        },
      });
      return id;
    },
    async update(tx, context, stored, input) {
      const { count } = await tx.deliveryRecord.updateMany({
        where: { id: stored.id, version: input.version },
        data: { ...orderValues(input, context, stored), ...bump },
      });
      return count;
    },
    remove: async (tx, where) => (await tx.deliveryRecord.deleteMany({ where })).count,
  },

  quality: {
    entity: "QUALITY",
    noun: "a quality inspection",
    dayOf: (input) => input.date,
    async find(tx, id) {
      const row = await tx.qualityRecord.findUnique({ where: { id }, include: withProduct });
      return row && fromQuality(row);
    },
    async list({ factoryId, since, skip, take }) {
      const where = { factoryId, inspectionDate: { gte: since } };
      const [rows, total] = await Promise.all([
        prisma.qualityRecord.findMany({
          where,
          include: withProduct,
          orderBy: [{ inspectionDate: "desc" }, { product: { name: "asc" } }],
          skip,
          take,
        }),
        prisma.qualityRecord.count({ where }),
      ]);
      return { rows: rows.map(fromQuality), total };
    },
    async insert(tx, { factoryId, userId }, input) {
      const { productId } = await productPlan(factoryId, input.date, input.productId);
      const { id } = await tx.qualityRecord.create({
        data: {
          ...qualityValues(input),
          factoryId,
          productId,
          inspectionDate: dayToDb(input.date),
          submittedById: userId,
        },
      });
      return id;
    },
    async update(tx, _context, { id }, input) {
      const { count } = await tx.qualityRecord.updateMany({
        where: { id, version: input.version },
        data: { ...qualityValues(input), ...bump },
      });
      return count;
    },
    remove: async (tx, where) => (await tx.qualityRecord.deleteMany({ where })).count,
  },

  inventory: {
    entity: "INVENTORY",
    noun: "a stock count",
    dayOf: (input) => input.date,
    async find(tx, id) {
      const row = await tx.inventoryRecord.findUnique({ where: { id }, include: withProduct });
      return row && fromInventory(row);
    },
    async list({ factoryId, since, skip, take }) {
      const where = { factoryId, snapshotDate: { gte: since } };
      const [rows, total] = await Promise.all([
        prisma.inventoryRecord.findMany({
          where,
          include: withProduct,
          orderBy: [{ snapshotDate: "desc" }, { product: { name: "asc" } }],
          skip,
          take,
        }),
        prisma.inventoryRecord.count({ where }),
      ]);
      return { rows: rows.map(fromInventory), total };
    },
    async insert(tx, { factoryId, userId }, input) {
      const { productId } = await productPlan(factoryId, input.date, input.productId);
      const { id } = await tx.inventoryRecord.create({
        data: {
          ...(await stockValues(tx, factoryId, productId, input.date, input)),
          factoryId,
          productId,
          snapshotDate: dayToDb(input.date),
          submittedById: userId,
        },
      });
      return id;
    },
    async update(tx, { factoryId }, { id, day, values }, input) {
      const { count } = await tx.inventoryRecord.updateMany({
        where: { id, version: input.version },
        data: { ...(await stockValues(tx, factoryId, values.productId as string, day, input)), ...bump },
      });
      return count;
    },
    remove: async (tx, where) => (await tx.inventoryRecord.deleteMany({ where })).count,
  },
};

// ── Shared workflow ─────────────────────────────────────────────────────────

const snapshot = ({ title, values }: Stored): Snapshot => ({ record: title, ...values });

const refusal = (user: SessionUser, stored: Stored, day: Day) =>
  stored.isOpen ? null : correctionRefusal(user.role, stored.day, day);

const toRecord = (user: SessionUser, domain: Domain, stored: Stored): EntryRecord => ({
  id: stored.id,
  factoryId: stored.factoryId,
  day: stored.day,
  title: stored.title,
  values: stored.values,
  version: stored.version,
  submittedBy: stored.submittedBy,
  updatedAt: stored.updatedAt.toISOString(),
  locked: can(user.role, `submit:${domain}`)
    ? refusal(user, stored, today())
    : "Your role can view these records but not change them.",
});

/** Serialises changes to one factory day, so checks and derived figures never race. */
const lockDay = (tx: Tx, factoryId: string, day: Day) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${factoryId}:${day}`}, 0))`;

function translate(error: unknown): never {
  const isDuplicate =
    (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") ||
    (error instanceof Error && error.message.includes("ProductionRecord_shift_overlap"));
  if (isDuplicate) {
    throw new ConflictError("This record already exists. Correct the existing record instead.");
  }
  throw error;
}

async function finish(
  user: SessionUser,
  domain: Domain,
  factoryId: string,
  days: Day[],
  stored: Stored | null,
): Promise<EntryResult> {
  try {
    for (const day of new Set(days)) await evaluateFactoryDay(factoryId, day);
  } catch (error) {
    // The record is saved; the scheduler evaluates again.
    console.error("[alerts] evaluation after a submission failed", error);
  }
  const [context, thresholds] = await Promise.all([
    resolvePeriodContext({ period: "monthly", startDate: days[0] }),
    getThresholds(),
  ]);
  const { factories } = await getFactoryPerformance({ ...context, hasPrevious: false }, thresholds, {
    factoryId,
  });
  const { kpis, status } = factories[0];
  return {
    record: stored && toRecord(user, domain, stored),
    month: {
      label: context.period.label,
      actual: kpis.actualProduction,
      target: kpis.productionTarget,
      achievement: kpis.productionAchievement,
      status,
    },
  };
}

/** @param factory must come from `assignedFactory`, never directly from the request. */
export async function submitEntry<D extends Domain>(
  domain: D,
  user: SessionUser,
  factory: { id: string; name: string },
  input: EntryInput<D>,
): Promise<EntryResult> {
  const records = modules[domain];
  const context: Context = { factoryId: factory.id, userId: user.id, today: today() };
  const day = records.dayOf(input);
  if (domain !== "deliveries") {
    if (day > context.today) throw new InvalidInputError("date", "Cannot be in the future.");
    if (day < firstEntryDay(context.today)) {
      throw new InvalidInputError("date", `Cannot be more than ${ENTRY_WINDOW_DAYS} days ago.`);
    }
  }
  const stored = await prisma
    .$transaction(async (tx) => {
      await lockDay(tx, factory.id, day);
      const id = await records.insert(tx, context, input);
      if (domain === "production" || domain === "equipment") await syncEquipment(tx, factory.id, day);
      const created = (await records.find(tx, id))!;
      await recordAudit(tx, {
        userId: user.id,
        factoryId: factory.id,
        entityType: records.entity,
        entityId: id,
        action: "CREATE",
        newValues: snapshot(created),
      });
      await publishEvent(tx, {
        kind: "record",
        factoryId: factory.id,
        message: `${factory.name} submitted ${records.noun}`,
        userId: user.id,
      });
      return created;
    })
    .catch(translate);
  return finish(user, domain, factory.id, [stored.day], stored);
}

/** Loads a record for changing. Someone else's record looks like one that does not exist. */
async function findOwn(domain: Domain, user: SessionUser, id: string): Promise<Stored> {
  const stored = await modules[domain].find(prisma, id);
  if (!stored || !canAccessFactory(user, stored.factoryId)) throw new NotFoundError("Record", id);
  const reason = refusal(user, stored, today());
  if (reason) throw new ForbiddenError(reason);
  return stored;
}

const STALE = "Someone else changed this record in the meantime. Reload it and try again.";

export async function correctEntry<D extends Domain>(
  domain: D,
  user: SessionUser,
  id: string,
  input: CorrectionInput<D>,
): Promise<EntryResult> {
  const records = modules[domain];
  const before = await findOwn(domain, user, id);
  if (!before.isOpen && !input.reason)
    throw new InvalidInputError("reason", "Give a reason for the correction.");
  const context: Context = { factoryId: before.factoryId, userId: user.id, today: today() };

  const after = await prisma.$transaction(async (tx) => {
    await lockDay(tx, before.factoryId, before.day);
    const count = await records.update(tx, context, before, input);
    if (count === 0) throw new ConflictError(STALE);
    if (domain === "production" || domain === "equipment")
      await syncEquipment(tx, before.factoryId, before.day);
    const updated = (await records.find(tx, id))!;
    // `before` was read outside the transaction; the version proves it is what was replaced.
    if (updated.version !== before.version + 1) throw new ConflictError(STALE);
    await recordAudit(tx, {
      userId: user.id,
      factoryId: before.factoryId,
      entityType: records.entity,
      entityId: id,
      action: before.isOpen ? "UPDATE" : "CORRECT",
      previousValues: snapshot(before),
      newValues: snapshot(updated),
      reason: input.reason,
    });
    const factory = await tx.factory.findUniqueOrThrow({ where: { id: before.factoryId } });
    await publishEvent(tx, {
      kind: "record",
      factoryId: before.factoryId,
      message: `${factory.name} ${before.isOpen ? "updated" : "corrected"} ${records.noun}`,
      userId: user.id,
    });
    return updated;
  });
  return finish(user, domain, before.factoryId, [after.day, before.day], after);
}

/** Removes a record entered by mistake. Its values stay in the audit log. */
export async function voidEntry(
  domain: Domain,
  user: SessionUser,
  id: string,
  { version, reason }: { version: number; reason: string },
): Promise<EntryResult> {
  const records = modules[domain];
  const before = await findOwn(domain, user, id);
  await prisma.$transaction(async (tx) => {
    await lockDay(tx, before.factoryId, before.day);
    if (before.version !== version || (await records.remove(tx, { id, version })) === 0) {
      throw new ConflictError(STALE);
    }
    if (domain === "production") await syncEquipment(tx, before.factoryId, before.day);
    await recordAudit(tx, {
      userId: user.id,
      factoryId: before.factoryId,
      entityType: records.entity,
      entityId: id,
      action: "VOID",
      previousValues: snapshot(before),
      reason,
    });
    const factory = await tx.factory.findUniqueOrThrow({ where: { id: before.factoryId } });
    await publishEvent(tx, {
      kind: "record",
      factoryId: before.factoryId,
      message: `${factory.name} voided ${records.noun}`,
      userId: user.id,
    });
  });
  return finish(user, domain, before.factoryId, [before.day], null);
}

/** Records that can still be changed, newest first; open orders come before delivered ones. */
export async function listEntries(
  domain: Domain,
  user: SessionUser,
  factoryId: string,
  { page, pageSize }: { page: number; pageSize: number },
): Promise<Paginated<EntryRecord>> {
  const { rows, total } = await modules[domain].list({
    factoryId,
    since: dayToDb(firstEntryDay(today())),
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return {
    items: rows.map((row) => toRecord(user, domain, row)),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

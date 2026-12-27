import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_TIMEZONE,
  dayToDb,
  dbToDay,
  resolveReportingPeriod,
  todayInTimezone,
} from "@/lib/date-filters";
import { ConflictError, InvalidInputError, NotFoundError } from "@/lib/errors";
import type { SessionUser } from "@/types/auth";
import type { Day } from "@/types/reporting";
import type { TargetPlan } from "@/types/target";
import { evaluateFactoryDay } from "./alert.service";
import { recordAudit } from "./audit.service";
import { publishEvent } from "./events.service";
import { resolveFilter } from "./performance.service";

const today = () => todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
const monthOf = (day: Day) => {
  const { start, end } = resolveReportingPeriod({ period: "monthly", startDate: day }, day);
  return { start, end };
};

function assertOpen(day: Day) {
  if (day < monthOf(today()).start) {
    throw new ConflictError("Targets of past months are closed.");
  }
}

export async function getTargetPlan(month: string, requested?: string): Promise<TargetPlan> {
  const { start, end } = monthOf(`${month}-01`);
  const within = { gte: dayToDb(start), lte: dayToDb(end) };
  const [factories, products, filter] = await Promise.all([
    prisma.factory.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        monthlyCapacity: true,
        productionTargets: { where: { targetPeriod: "MONTHLY", startDate: dayToDb(start) } },
      },
      orderBy: { code: "asc" },
    }),
    prisma.product.findMany({ select: { id: true, sku: true, name: true }, orderBy: { name: "asc" } }),
    resolveFilter({ factoryId: requested }),
  ]);
  const factoryId = filter.factoryId ?? factories[0].id;
  const [targets, output] = await Promise.all([
    prisma.productionTarget.findMany({
      where: { factoryId, startDate: within },
      orderBy: { startDate: "asc" },
    }),
    prisma.productionRecord.groupBy({
      by: ["productId"],
      where: { factoryId, productionDate: within },
      _sum: { actualQuantity: true },
    }),
  ]);
  return {
    month,
    isEditable: start >= monthOf(today()).start,
    today: today(),
    factories: factories.map(({ productionTargets, ...factory }) => ({
      ...factory,
      total: productionTargets.reduce((sum, target) => sum + target.targetQuantity, 0),
    })),
    factoryId,
    products: products.map(({ id, sku, name }) => {
      const own = targets.filter((target) => target.productId === id);
      return {
        productId: id,
        sku,
        name,
        monthly: own.find((target) => target.targetPeriod === "MONTHLY")?.targetQuantity ?? null,
        daily: own
          .filter((target) => target.targetPeriod === "DAILY")
          .map((target) => ({ date: dbToDay(target.startDate), quantity: target.targetQuantity })),
        actual: output.find((row) => row.productId === id)?._sum.actualQuantity ?? 0,
      };
    }),
  };
}

interface TargetInput {
  factoryId: string;
  productId: string;
  period: "DAILY" | "MONTHLY";
  date: Day;
}

async function resolveTarget({ factoryId, productId, period, date }: TargetInput) {
  assertOpen(date);
  const ids = await resolveFilter({ factoryId, productId });
  const range = period === "MONTHLY" ? monthOf(date) : { start: date, end: date };
  return {
    key: {
      factoryId: ids.factoryId!,
      productId: ids.productId!,
      targetPeriod: period,
      startDate: dayToDb(range.start),
    },
    range,
  };
}

/** Serialises target changes of one factory, so the capacity check cannot be raced. */
const lockTargets = (tx: Prisma.TransactionClient, factoryId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`targets:${factoryId}`}, 0))`;

async function describe(tx: Prisma.TransactionClient, factoryId: string, productId: string) {
  const [factory, product] = await Promise.all([
    tx.factory.findUniqueOrThrow({ where: { id: factoryId } }),
    tx.product.findUniqueOrThrow({ where: { id: productId } }),
  ]);
  return { factory, product };
}

export async function setTarget(user: SessionUser, input: TargetInput & { quantity: number }): Promise<void> {
  const { key, range } = await resolveTarget(input);
  const { quantity } = input;
  await prisma.$transaction(async (tx) => {
    await lockTargets(tx, key.factoryId);
    const { factory, product } = await describe(tx, key.factoryId, key.productId);
    if (input.period === "MONTHLY") {
      const { _sum } = await tx.productionTarget.aggregate({
        where: {
          factoryId: key.factoryId,
          targetPeriod: "MONTHLY",
          startDate: key.startDate,
          productId: { not: key.productId },
        },
        _sum: { targetQuantity: true },
      });
      const free = factory.monthlyCapacity - (_sum.targetQuantity ?? 0);
      if (quantity > free) {
        throw new InvalidInputError(
          "quantity",
          `${factory.name} has capacity for ${Math.max(0, free).toLocaleString("en-US")} units of this product this month.`,
        );
      }
    } else if (quantity > factory.monthlyCapacity) {
      throw new InvalidInputError("quantity", "This is more than the plant can build in a month.");
    }

    const where = { factoryId_productId_targetPeriod_startDate: key };
    const before = await tx.productionTarget.findUnique({ where });
    if (before?.targetQuantity === quantity) return;
    const saved = await tx.productionTarget.upsert({
      where,
      create: { ...key, endDate: dayToDb(range.end), targetQuantity: quantity },
      update: { targetQuantity: quantity },
    });
    const facts = { record: product.name, period: input.period, from: range.start, to: range.end };
    await recordAudit(tx, {
      userId: user.id,
      factoryId: key.factoryId,
      entityType: "TARGET",
      entityId: saved.id,
      action: before ? "UPDATE" : "CREATE",
      previousValues: before ? { ...facts, targetQuantity: before.targetQuantity } : undefined,
      newValues: { ...facts, targetQuantity: quantity },
    });
    await publishEvent(tx, {
      kind: "target",
      factoryId: key.factoryId,
      message: `Management changed a target of ${factory.name}`,
      userId: user.id,
    });
  });
  await evaluateFactoryDay(
    key.factoryId,
    input.period === "DAILY" || range.start > today() ? input.date : today(),
  );
}

export async function removeDailyTarget(
  user: SessionUser,
  input: Omit<TargetInput, "period">,
): Promise<void> {
  const { key } = await resolveTarget({ ...input, period: "DAILY" });
  await prisma.$transaction(async (tx) => {
    await lockTargets(tx, key.factoryId);
    const where = { factoryId_productId_targetPeriod_startDate: key };
    const before = await tx.productionTarget.findUnique({ where });
    if (!before) throw new NotFoundError("Daily target", input.date);
    await tx.productionTarget.delete({ where });
    const { factory, product } = await describe(tx, key.factoryId, key.productId);
    await recordAudit(tx, {
      userId: user.id,
      factoryId: key.factoryId,
      entityType: "TARGET",
      entityId: before.id,
      action: "VOID",
      previousValues: {
        record: product.name,
        period: "DAILY",
        from: input.date,
        to: input.date,
        targetQuantity: before.targetQuantity,
      },
    });
    await publishEvent(tx, {
      kind: "target",
      factoryId: key.factoryId,
      message: `Management changed a target of ${factory.name}`,
      userId: user.id,
    });
  });
  await evaluateFactoryDay(key.factoryId, input.date);
}

/** Starts a month from the one before it. Targets that are already set are kept. */
export async function copyPreviousMonth(user: SessionUser, month: string): Promise<{ created: number }> {
  const { start, end } = monthOf(`${month}-01`);
  assertOpen(start);
  const previousEnd = dayToDb(start);
  previousEnd.setUTCDate(0);
  const previous = monthOf(dbToDay(previousEnd));
  const source = await prisma.productionTarget.findMany({
    where: { targetPeriod: "MONTHLY", startDate: dayToDb(previous.start) },
    include: { product: { select: { name: true } } },
  });
  if (source.length === 0) throw new ConflictError("The previous month has no targets to copy.");
  return prisma.$transaction(async (tx) => {
    const created = await tx.productionTarget.createManyAndReturn({
      data: source.map(({ factoryId, productId, targetQuantity }) => ({
        factoryId,
        productId,
        targetQuantity,
        targetPeriod: "MONTHLY" as const,
        startDate: dayToDb(start),
        endDate: dayToDb(end),
      })),
      skipDuplicates: true,
    });
    for (const target of created) {
      const { product } = source.find(
        (item) => item.factoryId === target.factoryId && item.productId === target.productId,
      )!;
      await recordAudit(tx, {
        userId: user.id,
        factoryId: target.factoryId,
        entityType: "TARGET",
        entityId: target.id,
        action: "CREATE",
        newValues: {
          record: product.name,
          period: "MONTHLY",
          from: start,
          to: end,
          targetQuantity: target.targetQuantity,
        },
        reason: "Copied from the previous month",
      });
    }
    return { created: created.length };
  });
}

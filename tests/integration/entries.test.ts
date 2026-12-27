import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as postProduction } from "@/app/api/production/records/route";
import { DELETE as voidProduction, PATCH as patchProduction } from "@/app/api/production/records/[id]/route";
import { POST as postEquipment } from "@/app/api/equipment/records/route";
import { POST as postInventory } from "@/app/api/inventory/records/route";
import { POST as postDelivery } from "@/app/api/deliveries/records/route";
import { PATCH as patchDelivery } from "@/app/api/deliveries/records/[id]/route";
import { POST as postQuality } from "@/app/api/quality/records/route";
import { DELETE as deleteTarget, PUT as putTarget } from "@/app/api/targets/route";
import { GET as getOverview } from "@/app/api/dashboard/overview/route";
import { GET as getVersion } from "@/app/api/updates/route";
import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, addToDay, dayToDb, todayInTimezone } from "@/lib/date-filters";
import { evaluateFactoryDay, evaluateMissingSubmissions } from "@/services/alert.service";
import { subscribe } from "@/services/events.service";
import { getFactoryDay } from "@/services/submission.service";
import type { DashboardOverview } from "@/types/dashboard";
import type { EntryResult } from "@/types/entry";
import type { LiveEvent } from "@/types/live";
import { call, signInAs, type Actor } from "./helpers";

const FACTORY = "factory-03";
const today = todayInTimezone(DEFAULT_TIMEZONE);
const date = dayToDb(today);

let head: Actor;
let manager: Actor;
let supervisor: Actor;
let inventory: Actor;
let quality: Actor;
let productId: string;

/** Today is empty in the seed, so removing today's records restores the database. */
async function clean() {
  await prisma.productionRecord.deleteMany({ where: { productionDate: date } });
  await prisma.equipmentRecord.deleteMany({ where: { recordDate: date } });
  await prisma.qualityRecord.deleteMany({ where: { inspectionDate: date } });
  await prisma.inventoryRecord.deleteMany({ where: { snapshotDate: date } });
  await prisma.deliveryRecord.deleteMany({ where: { orderId: { startsWith: "TEST-" } } });
  await prisma.productionTarget.deleteMany({ where: { targetPeriod: "DAILY", startDate: date } });
}

beforeAll(async () => {
  [head, manager, supervisor, inventory, quality] = await Promise.all(
    ["ops.head", "manager.fac03", "production.fac03", "inventory.fac03", "quality.fac03"].map(signInAs),
  );
  await clean();
  productId = (await getFactoryDay(FACTORY, today))!.products[0].productId;
});
beforeEach(clean);
afterAll(async () => {
  await clean();
  await evaluateFactoryDay(FACTORY, today);
  await prisma.$disconnect();
});

const submit = (body: object = {}, actor = supervisor) =>
  call<EntryResult>(postProduction, "production/records", actor, "POST", {
    date: today,
    productId,
    shift: "MORNING",
    actualQuantity: 100,
    defectiveQuantity: 4,
    ...body,
  });
const month = async () =>
  (await call<DashboardOverview>(getOverview, `dashboard/overview?period=monthly&startDate=${today}`, head))
    .data;

describe("production submission", () => {
  it("is stored with its target and author, and reaches the company totals", async () => {
    const before = await month();
    const { status, data } = await submit();
    expect(status).toBe(200);
    const target = (await getFactoryDay(FACTORY, today))!.products[0].target;
    expect(data.record).toMatchObject({ factoryId: FACTORY, day: today, version: 1 });
    expect(data.record!.values.plannedQuantity).toBe(Math.round(target / 3));

    const stored = await prisma.productionRecord.findUniqueOrThrow({ where: { id: data.record!.id } });
    expect(stored).toMatchObject({ actualQuantity: 100, defectiveQuantity: 4, submittedById: supervisor.id });

    const after = await month();
    expect(after.kpis.actualProduction - before.kpis.actualProduction).toBe(100);
    const own = after.factories.find(({ id }) => id === FACTORY)!;
    expect(data.month.actual).toBe(own.kpis.actualProduction);
    expect(data.month.achievement).toBe(own.kpis.productionAchievement);
    // Shifts that were not reported are missing data, not lost output.
    // Both totals are rounded, so their difference can be one unit off.
    const added = after.kpis.productionTarget - before.kpis.productionTarget;
    expect(Math.abs(added - target / 3)).toBeLessThan(2);

    const [entry] = await prisma.auditLog.findMany({ where: { entityId: data.record!.id } });
    expect(entry).toMatchObject({
      action: "CREATE",
      userId: supervisor.id,
      factoryId: FACTORY,
      previousValues: null,
    });
    expect(entry.newValues).toMatchObject({ actualQuantity: 100 });
  });

  it("never overwrites: duplicates and a full day over shifts are conflicts", async () => {
    await submit();
    expect((await submit({ actualQuantity: 5 })).status).toBe(409);
    expect((await submit({ shift: "FULL_DAY" })).status).toBe(409);
    expect((await submit({ shift: "NIGHT" })).status).toBe(200);
  });

  it("accepts one of several simultaneous submissions", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => submit()));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409]);
  });

  it("is protected by the database itself", async () => {
    await submit();
    const row = await prisma.productionRecord.findFirstOrThrow({ where: { productionDate: date } });
    const copy = { ...row, id: undefined };
    await expect(prisma.productionRecord.create({ data: copy })).rejects.toThrow();
    await expect(prisma.productionRecord.create({ data: { ...copy, shift: "FULL_DAY" } })).rejects.toThrow();
  });

  it("rejects days and products without a target, the future and closed days", async () => {
    const field = async (body: object) => (await submit(body)).error?.details?.[0].field;
    const plan = (await getFactoryDay(FACTORY, today))!.products.map((product) => product.productId);
    const other = await prisma.product.findFirstOrThrow({ where: { id: { notIn: plan } } });
    expect(await field({ productId: other.id })).toBe("productId");
    expect(await field({ date: addToDay(today, 1) })).toBe("date");
    expect(await field({ date: addToDay(today, -32) })).toBe("date");
    expect(await field({ actualQuantity: 90_000_000 })).toBe("actualQuantity");
  });
});

describe("corrections", () => {
  it("need a reason and the current version, and keep the old values", async () => {
    const { id } = (await submit()).data.record!;
    const correct = (body: object) =>
      call<EntryResult>(patchProduction, `production/records/${id}`, supervisor, "PATCH", {
        version: 1,
        actualQuantity: 120,
        defectiveQuantity: 4,
        ...body,
      });
    expect((await correct({})).error?.details?.[0].field).toBe("reason");
    expect((await correct({ reason: "Counted twice" })).data.record).toMatchObject({ version: 2 });
    expect((await correct({ reason: "Stale version" })).status).toBe(409);
    const entry = await prisma.auditLog.findFirstOrThrow({ where: { entityId: id, action: "CORRECT" } });
    expect(entry).toMatchObject({ reason: "Counted twice" });
    expect([entry.previousValues, entry.newValues]).toMatchObject([
      { actualQuantity: 100 },
      { actualQuantity: 120 },
    ]);
  });

  it("are refused for other factories, and voiding is for the factory manager", async () => {
    const { id } = (await submit()).data.record!;
    const path = `production/records/${id}`;
    const body = { version: 1, reason: "Entered by mistake" };
    const stranger = await signInAs("manager.fac02");
    expect((await call(voidProduction, path, stranger, "DELETE", body)).status).toBe(404);
    expect((await call(voidProduction, path, supervisor, "DELETE", body)).status).toBe(403);
    expect((await call(voidProduction, path, manager, "DELETE", body)).status).toBe(200);
    expect(await prisma.productionRecord.count({ where: { id } })).toBe(0);
    expect(
      (await prisma.auditLog.findFirst({ where: { entityId: id, action: "VOID" } }))?.previousValues,
    ).toMatchObject({
      actualQuantity: 100,
    });
  });
});

describe("other records", () => {
  it("keep equipment figures in step with production", async () => {
    const equipment = {
      date: today,
      availableMinutes: 20_000,
      operatingMinutes: 15_000,
      downtimeMinutes: 5000,
      downtimeReason: "CHANGEOVER",
      equipmentStatus: "RUNNING",
    };
    expect((await call(postEquipment, "equipment/records", supervisor, "POST", equipment)).status).toBe(200);
    await submit();
    const row = await prisma.equipmentRecord.findFirstOrThrow({
      where: { factoryId: FACTORY, recordDate: date },
    });
    expect(row).toMatchObject({ totalUnits: 100, goodUnits: 96 });
    const tooMuch = { ...equipment, availableMinutes: 90_000_000 };
    expect((await call(postEquipment, "equipment/records", supervisor, "POST", tooMuch)).status).toBe(400);
  });

  it("calculate closing stock and ask about a gap in the opening stock", async () => {
    const previous = (await getFactoryDay(FACTORY, today))!.products[0].previousClosing!;
    const count = (body: object) =>
      call<EntryResult>(postInventory, "inventory/records", inventory, "POST", {
        date: today,
        productId,
        openingQuantity: previous,
        receivedQuantity: 10,
        issuedQuantity: 3,
        damagedQuantity: 2,
        ...body,
      });
    expect((await count({ openingQuantity: previous + 1 })).error?.details?.[0].field).toBe("remarks");
    expect((await count({})).data.record!.values.closingQuantity).toBe(previous + 5);
  });

  it("move an order from pending to late", async () => {
    const order = {
      orderId: "test-0001",
      customerName: "Acme Industries",
      orderedQuantity: 40,
      orderDate: addToDay(today, -10),
      expectedDate: addToDay(today, -1),
      dispatchStatus: "PENDING",
    };
    const { data } = await call<EntryResult>(postDelivery, "deliveries/records", inventory, "POST", order);
    expect(data.record).toMatchObject({ title: "TEST-0001", locked: null });
    const other = await signInAs("inventory.fac02");
    expect((await call(postDelivery, "deliveries/records", other, "POST", order)).status).toBe(409);
    const done = { ...order, version: 1, dispatchStatus: "DELIVERED", actualDate: today };
    const path = `deliveries/records/${data.record!.id}`;
    expect((await call(patchDelivery, path, inventory, "PATCH", done)).status).toBe(200);
    const row = await prisma.deliveryRecord.findUniqueOrThrow({ where: { orderId: "TEST-0001" } });
    expect(row.deliveryStatus).toBe("LATE");
  });

  it("store rejection reasons", async () => {
    const inspection = {
      date: today,
      productId,
      totalInspected: 100,
      passedFirstTime: 95,
      defectiveUnits: 3,
      reworkedUnits: 2,
    };
    const send = (body: object) =>
      call<EntryResult>(postQuality, "quality/records", quality, "POST", { ...inspection, ...body });
    expect((await send({})).error?.details?.[0].field).toBe("rejectionReasons");
    expect((await send({ rejectionReasons: ["SOLDERING"] })).data.record!.values.rejectionReasons).toEqual([
      "SOLDERING",
    ]);
  });
});

describe("targets", () => {
  const target = { factoryId: FACTORY, period: "DAILY", date: today };
  it("are changed by management and apply to the next submission", async () => {
    const set = (body: object) => call(putTarget, "targets", head, "PUT", { ...target, productId, ...body });
    expect((await set({ quantity: 90 })).status).toBe(200);
    expect((await submit()).data.record!.values.plannedQuantity).toBe(30);
    expect((await call(deleteTarget, "targets", head, "DELETE", { ...target, productId })).status).toBe(200);
    expect((await set({ period: "MONTHLY", quantity: 9_000_000 })).error?.details?.[0].field).toBe(
      "quantity",
    );
    expect((await set({ date: addToDay(today, -60), quantity: 5 })).status).toBe(409);
  });
});

describe("missing data", () => {
  it("raises its own alert, which clears once the record arrives", async () => {
    const day = addToDay(today, -1);
    const where = { factoryId: FACTORY, recordDate: dayToDb(day) };
    const record = await prisma.equipmentRecord.findFirstOrThrow({ where });
    const alerts = () =>
      prisma.alert.findMany({
        where: {
          factoryId: FACTORY,
          metricType: "MISSING_SUBMISSION",
          reportingPeriodStart: dayToDb(day),
          status: { not: "RESOLVED" },
        },
      });
    expect(await alerts()).toHaveLength(0);
    await prisma.equipmentRecord.deleteMany({ where });
    try {
      await evaluateMissingSubmissions();
      await evaluateMissingSubmissions();
      expect(await alerts()).toHaveLength(1);
      const { factories } = await month();
      // Unreported time leaves utilization alone instead of dragging it to zero.
      expect(factories.find(({ id }) => id === FACTORY)!.kpis.equipmentUtilization).toBeGreaterThan(50);
    } finally {
      await prisma.equipmentRecord.create({ data: record });
      await evaluateMissingSubmissions();
    }
    expect(await alerts()).toHaveLength(0);
    await prisma.alert.deleteMany({
      where: { factoryId: FACTORY, metricType: "MISSING_SUBMISSION", reportingPeriodStart: dayToDb(day) },
    });
  });
});

describe("live updates and audit", () => {
  it("push the event and change the version of the factory concerned only", async () => {
    const versionOf = async (actor: Actor) =>
      (await call<{ version: string }>(getVersion, "updates", actor)).data.version;
    const stranger = await signInAs("manager.fac02");
    const before = await Promise.all([versionOf(head), versionOf(manager), versionOf(stranger)]);
    let stop = () => {};
    const event = new Promise<LiveEvent>((resolve) => (stop = subscribe(resolve)));
    await new Promise((resolve) => setTimeout(resolve, 500));
    await submit();
    expect(await event).toMatchObject({ kind: "record", factoryId: FACTORY });
    stop();
    const after = await Promise.all([versionOf(head), versionOf(manager), versionOf(stranger)]);
    expect(after.map((version, index) => version !== before[index])).toEqual([true, true, false]);
  });

  it("cannot be rewritten", async () => {
    await submit();
    const { id } = await prisma.auditLog.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
    await expect(prisma.auditLog.update({ where: { id }, data: { reason: "tampered" } })).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id } })).rejects.toThrow();
  });
});

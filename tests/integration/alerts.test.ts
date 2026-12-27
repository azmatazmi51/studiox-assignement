import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { dayToDb } from "@/lib/date-filters";
import { ConflictError } from "@/lib/errors";
import { acknowledgeAlert, evaluateAlerts, listAlerts, resolveAlert } from "@/services/alert.service";
import { getDashboardOverview } from "@/services/dashboard.service";
import { sessionUser, signInAs } from "./helpers";
import type { PeriodQuery } from "@/types/reporting";

// A range no seeded week or month uses, so these tests never touch the demo alerts.
const start = "2026-08-04";
const end = "2026-09-17";
const query: PeriodQuery = { period: "custom", startDate: start, endDate: end };
const where = { reportingPeriodStart: dayToDb(start), reportingPeriodEnd: dayToDb(end) };
const clean = () => prisma.alert.deleteMany({ where });

afterEach(clean);
afterAll(() => prisma.$disconnect());

describe("alert engine", () => {
  it("raises one production alert per underperforming factory, with matching figures", async () => {
    await evaluateAlerts(query);
    const { factories } = await getDashboardOverview(query);
    const alerts = await prisma.alert.findMany({ where: { ...where, metricType: "PRODUCTION_ACHIEVEMENT" } });
    const behind = factories.filter(
      (factory) => factory.status === "warning" || factory.status === "critical",
    );
    expect(behind.length).toBeGreaterThan(0);
    expect(alerts.map((alert) => alert.factoryId).sort()).toEqual(behind.map((factory) => factory.id).sort());
    for (const alert of alerts) {
      const { kpis, status } = behind.find((factory) => factory.id === alert.factoryId)!;
      expect(alert.severity).toBe(status.toUpperCase());
      expect(alert.targetQuantity).toBe(kpis.productionTarget);
      expect(alert.actualQuantity).toBe(kpis.actualProduction);
      expect(alert.shortfallQuantity).toBe(kpis.productionShortfall);
    }
  });

  it("creates no duplicates when run again or concurrently", async () => {
    await Promise.all([evaluateAlerts(query), evaluateAlerts(query), evaluateAlerts(query)]);
    const count = await prisma.alert.count({ where });
    expect(count).toBeGreaterThan(0);
    expect((await evaluateAlerts(query)).created).toBe(0);
    expect(await prisma.alert.count({ where })).toBe(count);
    const groups = await prisma.alert.groupBy({ by: ["factoryId", "metricType"], where, _count: true });
    expect(groups.every((group) => group._count === 1)).toBe(true);
  });

  it("is backed by a database constraint", async () => {
    await evaluateAlerts(query);
    const { id, ...copy } = await prisma.alert.findFirstOrThrow({ where });
    expect(id).toBeTruthy();
    await expect(prisma.alert.create({ data: copy })).rejects.toMatchObject({ code: "P2002" });
  });

  it("does not judge a running period against its full target", async () => {
    const running: PeriodQuery = { period: "yearly" };
    const { factories } = await getDashboardOverview(running);
    // On pace for today, even if the full-period target is still some way off.
    const onPace = factories.filter((factory) => factory.status === "healthy");
    expect(onPace.length).toBeGreaterThan(0);
    for (const factory of onPace) {
      expect(factory.kpis.productionTarget).toBeLessThanOrEqual(factory.fullPeriodTarget);
    }

    await evaluateAlerts({ period: "monthly" });
    const month = await getDashboardOverview({ period: "monthly" });
    const { items } = await listAlerts(
      { period: "monthly" },
      { metricType: "PRODUCTION_ACHIEVEMENT", status: "OPEN" },
      { page: 1, pageSize: 100 },
    );
    const healthy = month.factories
      .filter((factory) => factory.status === "healthy")
      .map((factory) => factory.code);
    expect(items.filter((alert) => healthy.includes(alert.factoryCode))).toEqual([]);
  });

  it("resolves an alert by itself once the metric recovers", async () => {
    await evaluateAlerts(query);
    const { factories } = await getDashboardOverview(query);
    const factory = factories.find((item) => item.status === "healthy")!;
    const template = await prisma.alert.findFirstOrThrow({
      where: { ...where, metricType: "PRODUCTION_ACHIEVEMENT" },
    });
    const { id: _id, ...copy } = template;
    void _id;
    const stale = await prisma.alert.create({ data: { ...copy, factoryId: factory.id } });
    expect((await evaluateAlerts(query)).autoResolved).toBe(1);
    const after = await prisma.alert.findUniqueOrThrow({ where: { id: stale.id } });
    expect(after).toMatchObject({ status: "RESOLVED", resolvedById: null });
  });
});

describe("alert lifecycle", () => {
  it("goes from active to acknowledged to resolved, and stays resolved", async () => {
    await evaluateAlerts(query);
    const user = await sessionUser(await signInAs("ops.head"));
    const { id } = await prisma.alert.findFirstOrThrow({ where });

    expect(await acknowledgeAlert(id, user)).toMatchObject({
      status: "ACKNOWLEDGED",
      isRead: true,
      acknowledgedBy: user.name,
    });
    await expect(acknowledgeAlert(id, user)).rejects.toBeInstanceOf(ConflictError);
    expect(await resolveAlert(id, user)).toMatchObject({ status: "RESOLVED", resolvedBy: user.name });
    await expect(resolveAlert(id, user)).rejects.toBeInstanceOf(ConflictError);

    expect((await evaluateAlerts(query)).created).toBe(0);
  });
});

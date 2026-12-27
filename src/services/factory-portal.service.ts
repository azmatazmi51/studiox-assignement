import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, addToDay, dayToDb, todayInTimezone } from "@/lib/date-filters";
import { REPORTING_SHIFTS, firstEntryDay } from "@/lib/planning";
import type { FactoryRef } from "@/types/auth";
import type { EntryPlan, FactoryDashboard, ShiftSummary } from "@/types/factory-portal";
import type { Day, PeriodQuery } from "@/types/reporting";
import { listOpenAlerts } from "./alert.service";
import { percentage } from "./kpi.service";
import { getFactoryPerformance, getProductPerformance, getTrend } from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";
import { getDaySubmissions, getFactoryDay } from "./submission.service";

const currentDay = () => todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);

export async function getFactoryDashboard(factory: FactoryRef): Promise<FactoryDashboard> {
  const day = currentDay();
  const factoryId = factory.id;
  const [context, thresholds, week, alerts] = await Promise.all([
    // Always the calendar month of today, even before anyone has reported in it.
    resolvePeriodContext({ period: "monthly", startDate: day }),
    getThresholds(),
    getDaySubmissions({ start: addToDay(day, -7), end: day }, factoryId),
    listOpenAlerts(factoryId, 100),
  ]);
  const { period } = context;
  const [{ factories }, trend, products] = await Promise.all([
    getFactoryPerformance({ ...context, hasPrevious: false }, thresholds, { factoryId }),
    getTrend(period, { factoryId }, "daily"),
    getProductPerformance(period, thresholds, { factoryId }),
  ]);
  const { kpis, fullPeriodTarget, metricStatus } = factories[0];
  return {
    factory,
    day,
    today: week.find((item) => item.day === day) ?? null,
    overdue: week
      .filter((item) => item.day < day)
      .map((item) => ({ day: item.day, items: item.items.filter(({ done }) => !done) }))
      .filter(({ items }) => items.length > 0),
    period,
    kpis,
    fullPeriodTarget,
    metricStatus,
    thresholds,
    trend,
    products,
    alerts,
  };
}

export async function getEntryPlan(factoryId: string, day?: Day): Promise<EntryPlan> {
  const today = currentDay();
  const [plan, { activeMachines }] = await Promise.all([
    getFactoryDay(factoryId, day ?? today),
    prisma.factory.findUniqueOrThrow({ where: { id: factoryId } }),
  ]);
  return { day: day ?? today, today, firstDay: firstEntryDay(today), plan, activeMachines };
}

/** Output per shift. Full-day records cannot be attributed to a shift and form their own row. */
export async function getShiftSummary(query: PeriodQuery, factoryId?: string): Promise<ShiftSummary[]> {
  const { period } = await resolvePeriodContext(query);
  const rows = await prisma.productionRecord.groupBy({
    by: ["shift"],
    where: { factoryId, productionDate: { gte: dayToDb(period.start), lte: dayToDb(period.end) } },
    _count: true,
    _sum: { plannedQuantity: true, actualQuantity: true, defectiveQuantity: true },
  });
  return REPORTING_SHIFTS.flatMap((shift) => {
    const row = rows.find((item) => item.shift === shift);
    if (!row) return [];
    const planned = row._sum.plannedQuantity ?? 0;
    const actual = row._sum.actualQuantity ?? 0;
    return [
      {
        shift,
        records: row._count,
        planned,
        actual,
        defective: row._sum.defectiveQuantity ?? 0,
        achievement: percentage(actual, planned),
      },
    ];
  });
}

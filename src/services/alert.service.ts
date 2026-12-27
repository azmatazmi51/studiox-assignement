import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessFactory } from "@/lib/access";
import {
  DEFAULT_TIMEZONE,
  addToDay,
  buildBuckets,
  dayToDb,
  dbToDay,
  resolveReportingPeriod,
  todayInTimezone,
} from "@/lib/date-filters";
import { ConflictError, NotFoundError } from "@/lib/errors";
import type { AlertItem, AlertSeverity, AlertStatus, AlertSummary, EvaluationResult } from "@/types/alert";
import type { AlertType, Thresholds } from "@/types/metrics";
import type { Paginated } from "@/types/operations";
import type { SessionUser } from "@/types/auth";
import type { Day, DayRange, PeriodQuery, ReportingPeriod } from "@/types/reporting";
import { evaluateFactory, evaluateSubmissions, type AlertCandidate, type RuleOutcome } from "./alert-rules";
import { recordAudit } from "./audit.service";
import { publishEvent } from "./events.service";
import { getFactoryPerformance, resolveFilter } from "./performance.service";
import { resolvePeriodContext } from "./period.service";
import { getThresholds } from "./settings.service";
import { getDaySubmissions } from "./submission.service";

// ── Engine ──────────────────────────────────────────────────────────────────

/** Quarters and years have no alerts of their own; they are made up of monthly ones. */
const coversSeveralMonths = ({ type }: ReportingPeriod) => type === "quarterly" || type === "yearly";

/**
 * A custom range that spans exactly one calendar week or month is that week or month, so it
 * shares the same alerts instead of getting a parallel set.
 */
function periodTypeOf(period: ReportingPeriod): AlertItem["periodType"] {
  const matches = (type: "weekly" | "monthly") => {
    const calendar = resolveReportingPeriod({ period: type, startDate: period.start }, period.end);
    return calendar.start === period.start && calendar.end === period.end;
  };
  if (matches("weekly")) return "WEEKLY";
  return matches("monthly") ? "MONTHLY" : "CUSTOM";
}

interface Evaluation {
  range: DayRange;
  periodType: AlertItem["periodType"];
  evaluatedThrough: Day;
  factories: { id: string; outcomes: RuleOutcome[] }[];
}

/**
 * Reconciles stored alerts with fresh outcomes:
 *  - new breach → alert created;
 *  - breach with an open alert → figures refreshed, and re-raised as unread if it got worse;
 *  - recovered → open alert resolved automatically;
 *  - breach someone already resolved → left alone unless it escalated to critical.
 *
 * Running it repeatedly is safe. The partial unique index `Alert_open_unique` guarantees a
 * single open alert per factory, type and period even with concurrent runs.
 */
async function reconcile({ range, periodType, evaluatedThrough, factories }: Evaluation) {
  const result = { created: 0, updated: 0, autoResolved: 0 };
  const reportingPeriodStart = dayToDb(range.start);
  const reportingPeriodEnd = dayToDb(range.end);
  const figures = (candidate: AlertCandidate) => ({
    ...candidate,
    evaluatedThrough: dayToDb(evaluatedThrough),
  });

  await prisma.$transaction(async (tx) => {
    const existing = await tx.alert.findMany({
      where: {
        reportingPeriodStart,
        reportingPeriodEnd,
        factoryId: { in: factories.map(({ id }) => id) },
      },
      orderBy: { createdAt: "desc" },
    });
    const toCreate: Prisma.AlertCreateManyInput[] = [];

    for (const { id: factoryId, outcomes } of factories) {
      for (const outcome of outcomes) {
        if (outcome.state === "insufficient_data") continue;
        const history = existing.filter(
          (alert) => alert.factoryId === factoryId && alert.metricType === outcome.metricType,
        );
        const open = history.find((alert) => alert.status !== "RESOLVED");

        if (outcome.state === "healthy") {
          if (!open) continue;
          await tx.alert.update({
            where: { id: open.id },
            data: { status: "RESOLVED", resolvedAt: new Date(), isRead: true },
          });
          result.autoResolved += 1;
          continue;
        }

        const { candidate } = outcome;
        if (open) {
          const escalated = open.severity === "WARNING" && candidate.severity === "CRITICAL";
          await tx.alert.update({
            where: { id: open.id },
            data: {
              ...figures(candidate),
              ...(escalated && {
                status: "ACTIVE",
                isRead: false,
                acknowledgedAt: null,
                acknowledgedById: null,
              }),
            },
          });
          result.updated += 1;
          continue;
        }

        const last = history[0];
        const closedByUser = last !== undefined && last.resolvedById !== null;
        const escalated = last?.severity === "WARNING" && candidate.severity === "CRITICAL";
        if (closedByUser && !escalated) continue;
        toCreate.push({
          ...figures(candidate),
          factoryId,
          periodType,
          reportingPeriodStart,
          reportingPeriodEnd,
        });
      }
    }

    if (toCreate.length > 0) {
      const { count } = await tx.alert.createMany({ data: toCreate, skipDuplicates: true });
      result.created += count;
    }
  });
  return result;
}

/** Evaluates one weekly, monthly or custom period, for every factory or just one. */
async function evaluatePeriod(query: PeriodQuery, thresholds: Thresholds, factoryId?: string) {
  const context = await resolvePeriodContext(query);
  const { period } = context;
  if (period.elapsedDays === 0 || coversSeveralMonths(period)) {
    return { created: 0, updated: 0, autoResolved: 0 };
  }
  const { factories } = await getFactoryPerformance({ ...context, hasPrevious: false }, thresholds, {
    factoryId,
  });
  return reconcile({
    range: period,
    periodType: periodTypeOf(period),
    evaluatedThrough: period.effectiveEnd,
    factories: factories.map((factory) => ({
      id: factory.id,
      outcomes: evaluateFactory({
        factoryName: factory.name,
        kpis: factory.kpis,
        fullPeriodTarget: factory.fullPeriodTarget,
        period,
        thresholds,
      }),
    })),
  });
}

/** Finished days that are still chased for missing records. */
const MISSING_CHECK_DAYS = 7;

/** Raises or clears "missing submissions" for finished days. Today is still open, so never judged. */
export async function evaluateMissingSubmissions(only?: { factoryId: string; day: Day }) {
  const total = { created: 0, updated: 0, autoResolved: 0 };
  const today = todayInTimezone(process.env.BUSINESS_TIMEZONE ?? DEFAULT_TIMEZONE);
  const first = addToDay(today, -MISSING_CHECK_DAYS);
  if (only && (only.day < first || only.day >= today)) return total;
  const range = only ? { start: only.day, end: only.day } : { start: first, end: addToDay(today, -1) };

  const days = Map.groupBy(await getDaySubmissions(range, only?.factoryId), ({ day }) => day);
  for (const [day, factories] of days) {
    const result = await reconcile({
      range: { start: day, end: day },
      periodType: "DAILY",
      evaluatedThrough: day,
      factories: factories.map((factory) => ({
        id: factory.factoryId,
        outcomes: [evaluateSubmissions(factory.factoryName, day, factory.items)],
      })),
    });
    total.created += result.created;
    total.updated += result.updated;
    total.autoResolved += result.autoResolved;
  }
  return total;
}

/** Runs after a factory changes its data: that factory only, for the periods the day is part of. */
export async function evaluateFactoryDay(factoryId: string, day: Day): Promise<void> {
  const thresholds = await getThresholds();
  await Promise.all([
    evaluatePeriod({ period: "weekly", startDate: day }, thresholds, factoryId),
    evaluatePeriod({ period: "monthly", startDate: day }, thresholds, factoryId),
    evaluateMissingSubmissions({ factoryId, day }),
  ]);
}

/** Runs the engine for a selection. A quarter or year covers each of its elapsed months. */
export async function evaluateAlerts(query: PeriodQuery): Promise<EvaluationResult> {
  const [{ period }, thresholds] = await Promise.all([resolvePeriodContext(query), getThresholds()]);
  const total: EvaluationResult = { created: 0, updated: 0, autoResolved: 0, periods: [] };
  if (period.elapsedDays === 0) return total;

  const queries: PeriodQuery[] = coversSeveralMonths(period)
    ? buildBuckets({ start: period.start, end: period.effectiveEnd }, "monthly").map((month) => ({
        period: "monthly",
        startDate: month.start,
      }))
    : [{ period: period.type, startDate: period.start, endDate: period.end }];

  for (const item of queries) {
    const result = await evaluatePeriod(item, thresholds);
    total.created += result.created;
    total.updated += result.updated;
    total.autoResolved += result.autoResolved;
    total.periods.push(`${item.period}:${item.startDate}`);
  }
  return total;
}

/** What the scheduler runs: the current week and month, and recent days with missing records. */
export async function evaluateCurrentPeriods(): Promise<EvaluationResult> {
  const weekly = await evaluateAlerts({ period: "weekly" });
  const monthly = await evaluateAlerts({ period: "monthly" });
  const missing = await evaluateMissingSubmissions();
  return {
    created: weekly.created + monthly.created + missing.created,
    updated: weekly.updated + monthly.updated + missing.updated,
    autoResolved: weekly.autoResolved + monthly.autoResolved + missing.autoResolved,
    periods: [...weekly.periods, ...monthly.periods],
  };
}

// ── Queries ─────────────────────────────────────────────────────────────────

export interface AlertFilter {
  severity?: AlertSeverity;
  status?: AlertStatus | "OPEN";
  metricType?: AlertType;
  factoryId?: string;
  isRead?: boolean;
}

/**
 * Alerts that belong to a selection. Weeks and months match their own alerts and those of the
 * days inside them; a quarter or
 * year shows its monthly alerts; a custom range shows its own plus the weekly (up to a month) or
 * monthly alerts whose period overlaps it.
 */
function periodScope(period: ReportingPeriod): Prisma.AlertWhereInput {
  const start = dayToDb(period.start);
  const end = dayToDb(period.end);
  const exact = { reportingPeriodStart: start, reportingPeriodEnd: end };
  const overlapping = { reportingPeriodStart: { lte: end }, reportingPeriodEnd: { gte: start } };
  const daily = { periodType: "DAILY" as const, ...overlapping };
  switch (period.type) {
    case "weekly":
      return { OR: [{ periodType: "WEEKLY", ...exact }, daily] };
    case "monthly":
      return { OR: [{ periodType: "MONTHLY", ...exact }, daily] };
    case "quarterly":
    case "yearly":
      return { periodType: "MONTHLY", ...overlapping };
    case "custom":
      return {
        OR: [exact, daily, { periodType: period.totalDays <= 31 ? "WEEKLY" : "MONTHLY", ...overlapping }],
      };
  }
}

const alertInclude = {
  factory: { select: { code: true, name: true, location: true } },
  acknowledgedBy: { select: { name: true } },
  resolvedBy: { select: { name: true } },
} satisfies Prisma.AlertInclude;

type AlertRow = Prisma.AlertGetPayload<{ include: typeof alertInclude }>;

const toItem = (row: AlertRow): AlertItem => ({
  id: row.id,
  factoryId: row.factoryId,
  factoryCode: row.factory.code,
  factoryName: row.factory.name,
  factoryLocation: row.factory.location,
  metricType: row.metricType,
  severity: row.severity,
  title: row.title,
  description: row.description,
  recommendation: row.recommendation,
  periodType: row.periodType,
  periodStart: dbToDay(row.reportingPeriodStart),
  periodEnd: dbToDay(row.reportingPeriodEnd),
  evaluatedThrough: dbToDay(row.evaluatedThrough),
  metricValue: row.metricValue.toNumber(),
  thresholdValue: row.thresholdValue.toNumber(),
  targetQuantity: row.targetQuantity,
  actualQuantity: row.actualQuantity,
  shortfallQuantity: row.shortfallQuantity,
  fullPeriodTarget: row.fullPeriodTarget,
  status: row.status,
  isRead: row.isRead,
  acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
  acknowledgedBy: row.acknowledgedBy?.name ?? null,
  resolvedAt: row.resolvedAt?.toISOString() ?? null,
  resolvedBy: row.resolvedBy?.name ?? null,
  createdAt: row.createdAt.toISOString(),
});

export async function listAlerts(
  query: PeriodQuery,
  filter: AlertFilter,
  { page, pageSize }: { page: number; pageSize: number },
): Promise<Paginated<AlertItem> & { summary: AlertSummary; period: ReportingPeriod }> {
  const [{ period }, { factoryId }] = await Promise.all([
    resolvePeriodContext(query),
    resolveFilter({ factoryId: filter.factoryId }),
  ]);
  const scope: Prisma.AlertWhereInput = { AND: [periodScope(period)], factoryId };
  const where: Prisma.AlertWhereInput = {
    ...scope,
    severity: filter.severity,
    metricType: filter.metricType,
    isRead: filter.isRead,
    status: filter.status === "OPEN" ? { not: "RESOLVED" } : filter.status,
  };
  const open: Prisma.AlertWhereInput = { ...scope, status: { not: "RESOLVED" } };

  const [rows, total, all, openCount, unread, critical, warning] = await Promise.all([
    prisma.alert.findMany({
      where,
      include: alertInclude,
      // Enum order: ACTIVE < ACKNOWLEDGED < RESOLVED and WARNING < CRITICAL.
      orderBy: [
        { status: "asc" },
        { severity: "desc" },
        { reportingPeriodStart: "desc" },
        { factory: { code: "asc" } },
        { id: "asc" },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.alert.count({ where }),
    prisma.alert.count({ where: scope }),
    prisma.alert.count({ where: open }),
    prisma.alert.count({ where: { ...open, isRead: false } }),
    prisma.alert.count({ where: { ...open, severity: "CRITICAL" } }),
    prisma.alert.count({ where: { ...open, severity: "WARNING" } }),
  ]);

  return {
    period,
    items: rows.map(toItem),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    summary: {
      total: all,
      open: openCount,
      unread,
      critical,
      warning,
      resolved: all - openCount,
    },
  };
}

/** Everything still open for one factory, worst first, whatever period it belongs to. */
export async function listOpenAlerts(factoryId: string, take = 10): Promise<AlertItem[]> {
  const rows = await prisma.alert.findMany({
    where: { factoryId, status: { not: "RESOLVED" } },
    include: alertInclude,
    orderBy: [{ severity: "desc" }, { reportingPeriodEnd: "desc" }, { id: "asc" }],
    take,
  });
  return rows.map(toItem);
}

export async function getAlert(id: string): Promise<AlertItem> {
  const row = await prisma.alert.findUnique({ where: { id }, include: alertInclude });
  if (!row) throw new NotFoundError("Alert", id);
  return toItem(row);
}

/** Another factory's alert looks like one that does not exist. */
export async function getAlertFor(user: SessionUser, id: string): Promise<AlertItem> {
  const alert = await getAlert(id);
  if (!canAccessFactory(user, alert.factoryId)) throw new NotFoundError("Alert", id);
  return alert;
}

// ── Lifecycle ───────────────────────────────────────────────────────────────

/**
 * Applies a status change only if the alert is still in an allowed state, in a single
 * statement, so two people acting at once cannot overwrite each other.
 */
async function transition(
  id: string,
  user: SessionUser,
  action: "ACKNOWLEDGE" | "RESOLVE",
  from: AlertStatus[],
  data: Prisma.AlertUncheckedUpdateManyInput,
  rejection: string,
): Promise<AlertItem> {
  const before = await getAlert(id);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.alert.updateMany({ where: { id, status: { in: from } }, data });
    if (count === 0) throw new ConflictError(rejection);
    await recordAudit(tx, {
      userId: user.id,
      factoryId: before.factoryId,
      entityType: "ALERT",
      entityId: id,
      action,
      previousValues: { status: before.status },
      newValues: { status: data.status as string, title: before.title },
    });
    await publishEvent(tx, {
      kind: "alert",
      factoryId: before.factoryId,
      message: `${user.name} ${action === "RESOLVE" ? "resolved" : "acknowledged"} “${before.title}” at ${before.factoryName}`,
      userId: user.id,
    });
  });
  return getAlert(id);
}

export const acknowledgeAlert = (id: string, user: SessionUser) =>
  transition(
    id,
    user,
    "ACKNOWLEDGE",
    ["ACTIVE"],
    { status: "ACKNOWLEDGED", isRead: true, acknowledgedAt: new Date(), acknowledgedById: user.id },
    "Only active alerts can be acknowledged.",
  );

export const resolveAlert = (id: string, user: SessionUser) =>
  transition(
    id,
    user,
    "RESOLVE",
    ["ACTIVE", "ACKNOWLEDGED"],
    { status: "RESOLVED", isRead: true, resolvedAt: new Date(), resolvedById: user.id },
    "This alert is already resolved.",
  );

export async function setAlertRead(id: string, isRead: boolean): Promise<AlertItem> {
  const { count } = await prisma.alert.updateMany({ where: { id }, data: { isRead } });
  if (count === 0) throw new NotFoundError("Alert", id);
  return getAlert(id);
}

export async function markAllRead(query: PeriodQuery): Promise<{ updated: number }> {
  const { period } = await resolvePeriodContext(query);
  const { count } = await prisma.alert.updateMany({
    where: { AND: [periodScope(period)], isRead: false },
    data: { isRead: true },
  });
  return { updated: count };
}

/**
 * Reporting-period logic, shared by the backend services and the date picker so
 * both always agree on what "this month" means.
 *
 * Everything works on calendar days (`yyyy-MM-dd` strings), not instants:
 *  - the database stores facts in DATE columns, so there is no time part to shift;
 *  - "today" is derived once, in the business timezone, by `todayInTimezone`.
 * That keeps period boundaries identical whatever timezone the server or browser uses.
 */
import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  subYears,
} from "date-fns";
import type { Bucket, Day, DayRange, Granularity, PeriodQuery, ReportingPeriod } from "@/types/reporting";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const MAX_CUSTOM_RANGE_DAYS = 1100;

const WEEK = { weekStartsOn: 1 } as const; // ISO weeks: Monday to Sunday

// ── Day primitives ──────────────────────────────────────────────────────────

const toDay = (date: Date): Day => format(date, "yyyy-MM-dd");
const minDay = (a: Day, b: Day): Day => (a < b ? a : b);
const maxDay = (a: Day, b: Day): Day => (a > b ? a : b);

export const addToDay = (day: Day, days: number): Day => toDay(addDays(parseISO(day), days));

/** Inclusive number of days between two calendar days. */
export const countDays = ({ start, end }: DayRange): number =>
  differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;

export const formatDay = (day: Day, pattern = "d MMM yyyy"): string => format(parseISO(day), pattern);

/** True for a well-formed day that exists on the calendar (rejects 2026-02-30). */
export function isValidDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return !Number.isNaN(parsed.getTime()) && toDay(parsed) === value;
}

/** Calendar day at `now` in the given IANA timezone. */
export function todayInTimezone(timeZone = DEFAULT_TIMEZONE, now = new Date()): Day {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** PostgreSQL DATE values travel through Prisma as UTC midnight. */
export const dayToDb = (day: Day): Date => new Date(`${day}T00:00:00.000Z`);
export const dbToDay = (date: Date): Day => date.toISOString().slice(0, 10);

// ── Financial year ──────────────────────────────────────────────────────────

/** Indian financial year: Q1 is April to June, Q4 is January to March of the next calendar year. */
const FINANCIAL_YEAR_START_MONTH = 4;

export interface FinancialQuarter {
  /** Calendar year in which the financial year starts: 2026 for FY 2026–27. */
  financialYear: number;
  quarter: number;
}

export function financialQuarterOf(day: Day): FinancialQuarter {
  const [year, month] = day.split("-").map(Number);
  const monthsIn = (month - FINANCIAL_YEAR_START_MONTH + 12) % 12;
  return {
    financialYear: month >= FINANCIAL_YEAR_START_MONTH ? year : year - 1,
    quarter: Math.floor(monthsIn / 3) + 1,
  };
}

export function financialQuarterRange({ financialYear, quarter }: FinancialQuarter): DayRange {
  const start = new Date(financialYear, FINANCIAL_YEAR_START_MONTH - 1 + (quarter - 1) * 3, 1);
  return { start: toDay(start), end: toDay(endOfMonth(addMonths(start, 2))) };
}

export const formatFinancialYear = (financialYear: number): string =>
  `FY ${financialYear}–${String((financialYear + 1) % 100).padStart(2, "0")}`;

// ── Reporting periods ───────────────────────────────────────────────────────

export function formatRange({ start, end }: DayRange): string {
  if (start === end) return formatDay(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${formatDay(start, "d")}–${formatDay(end)}`;
  if (start.slice(0, 4) === end.slice(0, 4)) return `${formatDay(start, "d MMM")} – ${formatDay(end)}`;
  return `${formatDay(start)} – ${formatDay(end)}`;
}

function periodBounds(query: PeriodQuery, anchor: Day): DayRange {
  const date = parseISO(query.startDate ?? anchor);
  switch (query.period) {
    case "weekly":
      return { start: toDay(startOfWeek(date, WEEK)), end: toDay(endOfWeek(date, WEEK)) };
    case "monthly":
      return { start: toDay(startOfMonth(date)), end: toDay(endOfMonth(date)) };
    case "quarterly":
      return financialQuarterRange(financialQuarterOf(toDay(date)));
    case "yearly":
      return { start: toDay(startOfYear(date)), end: toDay(endOfYear(date)) };
    case "custom": {
      if (!query.startDate || !query.endDate) {
        throw new RangeError("A custom period needs both a start date and an end date.");
      }
      if (query.startDate > query.endDate) {
        throw new RangeError("The start date must be on or before the end date.");
      }
      return { start: query.startDate, end: query.endDate };
    }
  }
}

function previousRange(type: PeriodQuery["period"], range: DayRange, effectiveEnd: Day): DayRange {
  const elapsed = countDays({ start: range.start, end: effectiveEnd });
  const isComplete = effectiveEnd === range.end;
  const start = parseISO(range.start);
  switch (type) {
    case "weekly":
      return { start: addToDay(range.start, -7), end: addToDay(effectiveEnd, -7) };
    case "monthly":
    case "quarterly": {
      const isQuarter = type === "quarterly";
      const previousStart = isQuarter ? subMonths(start, 3) : subMonths(start, 1);
      const previousEnd = toDay(endOfMonth(isQuarter ? addMonths(previousStart, 2) : previousStart));
      // A finished period compares with the whole previous one, whatever its length.
      const end = isComplete ? previousEnd : minDay(toDay(addDays(previousStart, elapsed - 1)), previousEnd);
      return { start: toDay(previousStart), end };
    }
    case "yearly":
      return { start: toDay(subYears(start, 1)), end: toDay(subYears(parseISO(effectiveEnd), 1)) };
    case "custom":
      return { start: addToDay(range.start, -elapsed), end: addToDay(range.start, -1) };
  }
}

export function defaultGranularity(type: PeriodQuery["period"], days: number): Granularity {
  if (type === "weekly") return "daily";
  if (type === "monthly") return "weekly";
  if (type === "quarterly" || type === "yearly") return "monthly";
  if (days <= 31) return "daily";
  return days <= 182 ? "weekly" : "monthly";
}

function periodLabel(type: PeriodQuery["period"], range: DayRange): string {
  if (type === "monthly") return formatDay(range.start, "MMMM yyyy");
  if (type === "quarterly") {
    const { financialYear, quarter } = financialQuarterOf(range.start);
    return `Q${quarter} ${formatFinancialYear(financialYear)}`;
  }
  if (type === "yearly") return formatDay(range.start, "yyyy");
  return formatRange(range);
}

/**
 * Resolves a filter selection into concrete dates.
 * @param dataThrough latest day with recorded data. A running period is evaluated up to
 *   that day, so it is never judged against targets for days that have not happened.
 * @param compareThrough last finished day, when `dataThrough` is a day still being reported.
 */
export function resolveReportingPeriod(
  query: PeriodQuery,
  dataThrough: Day,
  compareThrough = dataThrough,
): ReportingPeriod {
  const range = periodBounds(query, dataThrough);
  // A period entirely in the future has no elapsed days; clamp to its start for range maths.
  const hasStarted = range.start <= dataThrough;
  const effectiveEnd = hasStarted ? minDay(range.end, dataThrough) : range.start;
  const totalDays = countDays(range);
  const previous = previousRange(
    query.period,
    range,
    compareThrough >= range.start ? minDay(effectiveEnd, compareThrough) : effectiveEnd,
  );
  return {
    ...range,
    type: query.period,
    effectiveEnd,
    totalDays,
    elapsedDays: hasStarted ? countDays({ start: range.start, end: effectiveEnd }) : 0,
    isPartial: effectiveEnd < range.end,
    previous,
    granularity: defaultGranularity(query.period, totalDays),
    label: periodLabel(query.period, range),
    previousLabel: formatRange(previous),
  };
}

/** Moves a selection by one week, month, quarter or year (or a custom range by its length), back or forward. */
export function shiftPeriod(period: ReportingPeriod, direction: -1 | 1): PeriodQuery {
  const start = parseISO(period.start);
  switch (period.type) {
    case "weekly":
      return { period: "weekly", startDate: toDay(addDays(start, 7 * direction)) };
    case "monthly":
      return { period: "monthly", startDate: toDay(addMonths(start, direction)) };
    case "quarterly":
      return { period: "quarterly", startDate: toDay(addMonths(start, 3 * direction)) };
    case "yearly":
      return { period: "yearly", startDate: toDay(addYears(start, direction)) };
    case "custom": {
      const days = period.totalDays * direction;
      return {
        period: "custom",
        startDate: addToDay(period.start, days),
        endDate: addToDay(period.end, days),
      };
    }
  }
}

// ── Aggregation buckets ─────────────────────────────────────────────────────

const BUCKET_END: Record<Granularity, (date: Date) => Date> = {
  daily: (date) => date,
  weekly: (date) => endOfWeek(date, WEEK),
  monthly: endOfMonth,
  yearly: endOfYear,
};

function bucketLabel(range: DayRange, granularity: Granularity): string {
  switch (granularity) {
    case "daily":
      return formatDay(range.start, "EEE d MMM");
    case "weekly":
      return range.start === range.end
        ? formatDay(range.start, "d MMM")
        : range.start.slice(0, 7) === range.end.slice(0, 7)
          ? `${formatDay(range.start, "d")}–${formatDay(range.end, "d MMM")}`
          : `${formatDay(range.start, "d MMM")}–${formatDay(range.end, "d MMM")}`;
    case "monthly":
      return formatDay(range.start, "MMM yyyy");
    case "yearly":
      return formatDay(range.start, "yyyy");
  }
}

/**
 * Splits a range into contiguous buckets aligned to calendar units and clipped to the
 * range, so every day is counted exactly once even when a week straddles a month end.
 */
export function buildBuckets(range: DayRange, granularity: Granularity): Bucket[] {
  const buckets: Bucket[] = [];
  let start = range.start;
  while (start <= range.end) {
    const end = minDay(toDay(BUCKET_END[granularity](parseISO(start))), range.end);
    buckets.push({ start, end, label: bucketLabel({ start, end }, granularity) });
    start = addToDay(end, 1);
  }
  return buckets;
}

/** Days shared by two ranges (0 when disjoint). */
export function overlapDays(a: DayRange, b: DayRange): number {
  const start = maxDay(a.start, b.start);
  const end = minDay(a.end, b.end);
  return start > end ? 0 : countDays({ start, end });
}
